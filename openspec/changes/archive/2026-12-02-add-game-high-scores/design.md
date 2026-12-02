## Context

`HighScoreTable` lists the answer rows of `GET /v1/high-scores`, and the running player joins that list as one row. `RightPanel` keeps the demo rail and the table mounted, so a selection change moves no timer. `useHighScores` owns one newest read and keeps the rows of the last good read.

A list entry holds exactly five positions: session id, name, score, date, and type. It carries no game id. The server keeps the global high-score tables in memory, and `PentixGameLifecycle` keeps every stored game, session, and action log. `rankGameSessions` already ranks the finished sessions of one game for the detail read and the replay read.

The right column is four demo slots wide. The project has no DOM test harness: `tests/pentix-web.test.mjs` runs pure modules with `node --experimental-strip-types`, and the server tests import the built `dist` output. React is version 19, and the project adds no dependency for a UI surface.

## Goals / Non-Goals

**Goals:**

- Add one `Scores` button to each stored high-score row.
- Show one game's best results in a modal dialog, capped at `20` rows with one row per user.
- Keep the main `AI` checkbox as the one filter for both the panel and the dialog.
- Provide one app-wide loading overlay and use it for the game read.
- Remove four unused gameplay action endpoints and their contracts without touching the engine, the import, or the demo runs.
- Carry `gameId` to the client, so the next change can start a session from the dialog.

**Non-Goals:**

- Start or replay a session from the dialog. The next change owns that flow.
- Change the columns, the order, or the `1000`-row tables of the main high-score panel.
- Add sorting, pagination, a refresh control, or a type drop-down to the dialog.
- Require authentication for a high-score read.
- Support two API versions at once.

## Decisions

### The game scores open in a modal dialog

`Game` owns one `gameScoresRow: HighScoreRow | undefined` state. A row button sets that row and starts one read. The dialog is a new `GameHighScoreDialog` beside the `RightPanel`. It carries `role="dialog"`, `aria-modal="true"`, and `aria-labelledby` for its `Game high scores` title. It holds a `Close` button and one `AI` checkbox. The Escape key closes it. Focus moves to the `Close` button on open and returns to the row button on close. The dialog body scrolls, so `20` rows never grow the page.

The dialog does not pause the board or a demo board. A read is passive, and the running game keeps its timers.

Alternative rejected: an expanding row inside the table. The right column leaves no width for a second four-column table, and an expanded row would disturb the scroll position and the `aria-current` row.

### The game read uses the clicked session id

The new operation is `GET /v1/high-scores/{sessionId}/game?type=ai|both|human`. The body holds `gameId`, `type`, and the compact `scores` array. The route resolves the session, then ranks the finished sessions of its game.

The clicked row holds only a session id, so this key needs no extra field. The response carries `gameId`, which the next change passes to `POST /v1/game-sessions`. The list entry keeps its five positions, so no existing reader changes.

Alternatives rejected:

- Add `gameId` to the list entry. That breaks the compact entry form and every reader of it.
- `GET /v1/games/{gameId}/high-scores`. The row holds no game id, so the client would need a second read first.
- Reuse `GET /v1/high-scores/{sessionId}`. That body reports one row's statistics and a `bestSessions` list of at most `32` rows. It has no `type` filter and no user dedupe, so it does not answer this question.

```mermaid
sequenceDiagram
    participant U as Player
    participant T as HighScoreTable
    participant G as Game
    participant F as useGameHighScores
    participant O as LoadingOverlay
    participant S as PentixServer

    U->>T: activate Scores on a row
    T->>G: onOpenGameScores(row)
    G->>F: read(row.sessionId, showAiScores)
    F->>O: beginLoading("Loading game high scores…")
    F->>S: GET /v1/high-scores/{sessionId}/game?type=...
    S-->>F: 200 { gameId, type, scores }
    F->>O: stop()
    F-->>G: rows and gameId
    G-->>U: modal shows the table
```

### The server ranks finished sessions, then keeps one row per user

A new `game-high-scores.ts` builds the body from lifecycle memory:

1. Read the session with `lifecycle.getReplayedSession(sessionId)`. An absent session, absent log, or absent game answers `404`.
2. Rank every finished session of the session's game by `score` descending, then `achievedAt` ascending, then `sessionId` ascending.
3. Filter by the requested user type. A session of a user that the store no longer retains counts as `human`, as `toBestSession` already does.
4. Walk the ranked list and keep the first row of each `userId`.
5. Stop at `GAME_HIGH_SCORE_ROW_COUNT`, which is `20`.

`best-sessions.ts` gains an uncapped `rankAllGameSessions`, and `rankGameSessions` keeps its current cap on top of it. The cap therefore follows the dedupe, so duplicates never reduce the list below the available distinct users.

The ranking source is the stored sessions, not the global high-score tables. A weak session of one game can miss the global `1000` rows, yet it still belongs to its game. The `achievedAt` value follows the existing rule: the high-score row value when one exists, else the UUIDv7 timestamp of the session id.

Alternative rejected: filter `HighScoreService` rows by game. The in-memory row holds no `gameId`, so that path needs a new field and a larger table.

### One `AI` state feeds the panel and the dialog

`Game` keeps `showAiScores`, and both surfaces change that one value. While the dialog is open, a change starts one new dialog read. The main panel read still runs only while its body is visible, which keeps the existing rule. The two checkboxes therefore never disagree.

Alternative rejected: a second checkbox inside the dialog. Two controls would carry two values for one setting.

### The loading overlay is a module store, not a provider

`apps/pentix-web/src/loading/loadingStore.ts` holds a count and one message. `beginLoading(message)` raises the count and answers a stop function. `subscribeLoading` and `loadingSnapshot` feed `useSyncExternalStore`. The first message stays while the count is above zero, and the last stop hides the overlay.

`LoadingOverlay` renders one fixed layer with a loading spinner, the message, `role="status"`, and `aria-live="polite"`. It blocks pointer input and sits above the dialog. It does not trap focus and does not pause a timer. `useScoreRead` calls the stop function in a `finally` block and stops every in-flight load on unmount. A rejection, a stale answer, and an unmount each end the load.

React has no built-in overlay. `Suspense` covers lazy content, and `useTransition` marks pending UI, but neither draws an app-wide progress surface. A provider would add wiring around one module store, and a third-party loading spinner would add a dependency.

### The four action endpoints leave the server

The change removes these route configs, their handlers, `MoveRequestSchema`, `RotateRequestSchema`, and the `move`, `rotate`, `tick`, and `drop` methods of `PentixGameLifecycle`. It also removes `persistAction` and `appendAction`, because no remaining route records an HTTP action. A session still starts with an empty log. The import and the demo runs stay the writers of a stored log, and `next-piece` still changes a session and can finish it.

The browser never calls the four endpoints, because it plays locally through the shared engine. A demo run calls the engine directly. The removal therefore changes no client behavior.

The removal is a breaking change under `api-versioning`. It ships inside `/v1` because no repository client calls the removed paths. The API has no external consumer today. This design records the exception, the README names the removed operations, and the archive adds one row to `docs/decisions/README.md`. A later breaking change follows the normal new-prefix rule.

Alternative rejected: keep the endpoints and mark them deprecated. They would keep a second gameplay path and its tests alive, and the task asks for removal.

### The client reuses the compact entry decode

`fetchGameHighScores` reads `gameId` and `type`, then calls `decodeHighScoreList` for `scores`. The dialog therefore works on the same `HighScoreRow` values as the panel. The dialog table extracts the row class and name helpers from `HighScoreTable`. Both tables then keep one AI prefix, one origin color rule, and one latest-row marker. The dialog holds no current-player row and no ` (you)` suffix.

The `20`-row cap lives in `pentix-core` as `GAME_HIGH_SCORE_ROW_COUNT`, so the server cap and the client rejection cannot drift. The panel and the dialog share `ScoreTable` and `ScoreRow` for the table markup and `useScoreRead` for the newest-answer state machine. The panel keeps its three message strings, and the dialog keeps its own.

## Risks / Trade-offs

- A published `/v1` contract loses four operations → The README names the removal, the archive records the decision, and no repository client calls the paths. A third-party client would need the next major prefix.
- The game read scans every session of one game before the cap → The lifecycle keeps sessions in memory. A table holds at most `1000` rows per type. Measure the read if one game ever grows past that bound.
- Two users can share a name → The dedupe keys on `userId`, not the name.
- A failed dialog read leaves an empty table → The dialog shows `Game high scores are unavailable.` and keeps its close control. A reopen starts a new read.
- A load can leak if a caller forgets the stop function → The read hook calls it in `finally`. The store test covers one load, nested loads, and a repeated stop.
- Focus movement has no automated test → The task list includes a browser check of the open and close focus path.

## Migration Plan

No stored row changes, so the change needs no data migration. Deploy the server first and the web bundle second. An old web bundle stays compatible, because it never calls the four removed operations. A rollback reverts the commit, restores the four routes and their tests, and leaves every table as it was.

## Open Questions

None.
