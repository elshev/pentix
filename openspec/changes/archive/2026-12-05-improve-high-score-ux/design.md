## Context

The high-score feature is split across the right-panel list, the per-game dialog,
the session import, and the server's high-score table. The list reads on a panel
selection, the dialog reads on open and on every `AI` toggle, and rail sessions
are only imported during a replay. The game-over card always says `Play again`,
even after a replay. The authentication dialog already sets two `autocomplete`
values. It has no stable field ids, and it marks the repeat-password field as
another `new-password` field. A password manager can therefore fill or save that
field.

The change touches the browser state, two React surfaces, the import contract, and
the styles. It adds no dependency and no storage schema version.

## Goals / Non-Goals

**Goals:**

- Make the high-score table the default panel and load it on the first paint.
- Make one row action compact and discoverable, with a pointer double-click
  shortcut and a keyboard path.
- Keep the table current after a player or rail import, even while the rail is
  visible.
- Read one game's high scores once with both user types, then filter locally.
- Save rail AI sessions for normal player games, not only replay games.
- Clarify the replay game-over action and improve the authentication form's
  password-manager metadata.
- Keep the existing server row limits, replay replacement rule, and modal focus
  rules.

**Non-Goals:**

- No new high-score table column, sort, pagination, or refresh control.
- No change to the twenty-row cap of a game dialog.
- No server-side schema version or migration.
- No shared server game identity for a normal player game and its rail sessions.
  A rail session without `gameId` gets its own game row. Grouping every session
  of a normal game is a later change.
- No new password-manager integration beyond standard field metadata and vendor
  ignore attributes.

## Decisions

### D1: Start the right panel on `High scores` and read on mount

`Game.tsx` initializes `rightPanel` to `high-scores`. One mount effect starts the
first list read with the current `showAiScores` value, which is `false` on a fresh
page. The existing selection and checkbox handlers keep their single-read rule.

Alternatives considered:

- Keep `Demo boards` as the default and read only on selection. Rejected: the
  request makes `High scores` the default surface.
- Make `useHighScores` self-read on mount. Rejected: the hook would hide the
  read policy in a lower layer, and the panel can start hidden in tests.

A newest-read guard already exists in `useScoreRead`, so the mount read and a
quick selection cannot make an older answer win.

### D2: One compact row action, with double-click as a shortcut

`ScoreRow` keeps the `...` button as the keyboard action. The button keeps the
accessible name `Game scores for <name>` and the `Game scores for` name is not
visible anymore. The button element is the focus-return trigger of the dialog.

The row gets an `onDoubleClick` handler that opens the same dialog and uses the
row's button as the trigger. The handler does nothing when:

- the row is the current-player row.
- row actions are disabled by a running player game.
- the event target is inside a button, so a double-click on `...` or `Play` does
  not open or start a second action.

The row stays non-focusable and keeps no button or link role. A double-click on an
empty cell is a pointer shortcut, not a keyboard path.

Alternatives considered:

- Make the row a button. Rejected: the table would gain a focus stop per row and
  a nested-button problem with the two existing actions.
- Use a separate `Game scores` text button. Rejected: the request asks for `...`.

### D3: Hide the action headers, keep their accessible names

`ScoreTable` renders the two action header cells with no visible text. Each keeps
an `aria-label` (`Game scores` and `Replay game`) so a screen reader still
announces the columns. The column widths shrink to fit `...` and the play glyph.

### D4: One `both` read per game dialog, local filtering

`useGameHighScores.read(sessionId)` always builds
`GET /v1/high-scores/<sessionId>/game?type=both`. The dialog stores the answer and
derives the visible rows with `showAiScores ? rows : rows.filter(type === 'human')`.
The state line and rank come from the filtered list. A change of the shared `AI`
checkbox changes only the filter. It sends no request. The read still rejects more
than twenty entries, so the cap applies to the cached answer.

`Game.tsx` stops calling `gameScores.read` from `changeShowAiScores`. The panel's
own checkbox change keeps its list read.

Alternatives considered:

- Keep the current per-toggle read. Rejected: the request explicitly asks to read
  once and filter locally.
- Read `type=human` first and upgrade to `both`. Rejected: two reads and a
  loading state on a checkbox change.

Trade-off: a `both` answer holds at most twenty entries. A local human filter
can therefore show fewer than twenty human rows when AI rows occupy part of the
answer. The
request accepts that because the answer stays small.

### D5: Refresh the list after every stored import

`refreshScores` reads the list whenever an import answers with `stored` true,
regardless of `rightPanel`. The open game dialog also reads again. The newest-read
guard keeps a late answer from replacing a newer one.

This fixes the reported missing row when the rail is visible. The hidden table is
then current when the operator selects it, and the selection still starts one
fresh read for its own answer.

Alternatives considered:

- Mark the table dirty and read only on the next selection. Rejected: the player
  reported the row missing, and the table can already be read safely while hidden.
- Refresh only after a human import. Rejected: a rail import changes the AI table,
  which the same list can show.

### D6: Record and import rail sessions for every player board set

`GameState` gains a `boardSetOrigin` value, `player` or `demo`. `startSession`
sets it from the start phase. It sets `player` for `start`, `restart`, and
`replay`. It sets `demo` for the attract demo and its restart. A game-over keeps
the value.

`gameReducer.ts` records each demo board's action log when
`boardSetOrigin === 'player'`, including a replay. The status change to
`game-over` keeps that board's log. During an attract demo the rail still records
nothing.

`useDemoSessionImport` watches every rail board and sends one import per finished
board session id for a `player` board set. The body always carries `engineId`,
`seedColumn`, `openingLevel`, and the played pieces. It carries `gameId` only while
`state.replay` is defined. A rail import sends no token.

`apps/pentix-server/src/session-imports.ts` accepts an `engineId` body without
`gameId`. It resolves the AI user from the engine and builds a new game from the
body `pieceIds`, exactly as a human body without `gameId` does. With `gameId`, the
old replay path and replacement rule stay in place. `seedColumn` remains required
with `engineId` and is checked against the built game's width.

```mermaid
sequenceDiagram
  participant Player as Browser player
  participant Board as Rail board
  participant Client as useDemoSessionImport
  participant Server as POST /v1/session-imports
  Player->>Board: player game starts (boardSetOrigin=player)
  Board->>Board: play and reach game-over
  Board->>Client: finished session id + log
  Client->>Server: engineId, seedColumn, pieces, (gameId only in replay)
  Server->>Server: resolve AI user
  alt replay body
    Server->>Server: extend stored game and apply replacement rule
  else normal player body
    Server->>Server: create a new game from pieceIds
  end
  Server-->>Client: 201 stored true
  Client->>Player: refresh the high-score list
```

Alternatives considered:

- Buffer rail imports until the human import and share the server game. Rejected
  for this change. It fails for a guest. It fails for an abandoned player game. It
  fails for a request order that finishes the rail after the human body. It also
  needs a new import answer field and a queue.
- Create a server game when the player game starts. Rejected: it makes game start
  depend on the network and changes the local game identity.
- Continue importing only during a replay. Rejected: the request asks for AI
  sessions from normal play.

### D7: `New game` on the game-over card of a replay

`GameOverOverlay` receives whether the finished session came from a replay. When
true, the restart button reads `New game` and its tooltip says `New game (Enter)`.
Otherwise it reads `Play again` as today. The action still dispatches `restart`,
which creates a fresh game and clears `replay`.

Alternatives considered:

- Add `Replay same game` beside `New game`. Rejected: it needs another replay read
  and was not requested. The request only asks to remove the ambiguity.

### D8: Gray gradient for AI rows

`App.css` replaces the AI sky color with a neutral gray text gradient, for example
`linear-gradient(90deg, #e5e7eb, #6b7280)`, clipped to the text of the AI cells.
A solid `#cbd5e1` fallback keeps the text legible when `background-clip: text` is
unavailable. The action buttons reset their text fill so `...` and the play glyph
stay visible. The human, current-player, and latest-row styles keep their current
colors and tint.

### D9: Password-manager metadata lives in one module

`authForm.ts` exports a `AUTH_FIELD_METADATA` value with the stable ids, names,
autocomplete values, and repeat-field ignore attributes. `AuthDialog.tsx` reads
that value, associates each label through `htmlFor`/`id`, and uses:

- `name="username"`, `id="auth-name"`, `autoComplete="username"` for the name.
- `name="password"`, `id="auth-password"`,
  `autoComplete="current-password"` in login and `new-password` in register.
- `name="passwordConfirmation"`, `id="auth-password-confirmation"`,
  `autoComplete="off"`, `data-1p-ignore`, `data-bwignore`,
  `data-lpignore="true"`, and `data-protonpass-ignore` for the repeat field.

The ignore attributes are vendor hints. The form keeps its current submit,
mismatch, and busy rules. The app stores only the auth token, never a password.

### D10: Test at the pure-module seam

- `highScoreRows.ts` exports the row label and the human/AI filter. The web test
  can then assert `...`, the local filter, and the twenty-row cache behavior
  without a DOM renderer.
- `gameReducer.ts` tests cover `boardSetOrigin` and rail logging outside a replay.
- `session-imports.ts` tests cover an AI body with no `gameId`.
- `authForm.ts` metadata tests cover both modes and the repeat-field ignore set.
- Server tests keep the replay and replacement cases and add the new AI body case.

## Risks / Trade-offs

- **Hidden list reads add requests.** Each stored rail import can start one list
  read while the rail is visible. The newest-read guard protects ordering. If a
  burst is noisy, a later change can coalesce reads, but the row must not be
  missing.
- **Normal AI sessions do not share the player's game row.** Each no-`gameId` AI
  body creates its own game, so its game dialog lists that one session. Replay
  sessions still land on the stored game. This keeps the import order independent.
- **Game-row growth.** Saving every rail session adds game and session rows. The
  high-score tables keep their existing 1000-row limits, and the data file already
  grows through demo runs. The operator backup path stays the same.
- **Vendor ignore attributes are best-effort.** A manager may ignore them. The
  fields stay valid standard HTML, and no password is stored by the app.
- **Local filtering can hide human rows in a mixed twenty-row answer.** This is
  the accepted cost of one cached read.
- **Double-click on a row is not a keyboard action.** The `...` button remains the
  focusable path, so accessibility does not depend on the pointer.
- **The `New game` label only appears for a replay.** A normal finished game keeps
  `Play again`, which still starts a fresh game.

## Migration Plan

1. Deploy the server first. An old client sends `gameId` on every rail body it
   sends today, so the old path stays valid. The new server also accepts the new
   no-`gameId` body.
2. Build the browser. The new client sends rail bodies without `gameId` only for a
   normal player board set. A replay body still names its stored game.
3. Run `npm run build`, `npm run lint`, and `npm test`.
4. Update README, GLOSSARY, foundation, and the affected capability docs.
5. Rollback: revert the client to a prior build. The server accepts the old body.
   If the server must roll back first, deploy the matching old client too, because
   the old server answers `400` to a new no-`gameId` AI body. Stored AI rows stay
   valid under the old schema.
