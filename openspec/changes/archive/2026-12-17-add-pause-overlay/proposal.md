## Why

The Pause button works only during a player game, and it has no Ctrl shortcut.
The attract demo cannot pause, so an operator cannot freeze a demo to examine
its board. The next step is a step-by-step replay over the paused demo board.

## What Changes

- `Control` becomes the Pause hotkey. It pauses and resumes a player game and
  the attract demo. The existing `P` key stays as an alias.
- The attract demo gains a `demo-paused` phase. A pause stops the main demo and
  every rail demo board. A resume continues the same sessions from the same
  piece.
- `Space` resumes a paused game. `Enter` in `demo-paused` still starts a player
  game.
- The pause overlay gains the `Resume` button and a short hotkey hint. The
  `Resume` button carries the `Space` tooltip.
- The pause overlay shows the main board's current session to a signed-in user
  with `isAdmin` `true`. Every other user sees no board in the overlay. The
  board reads the frozen session, so a later step-by-step replay needs no new
  state source.
- The rail swap and the rail demo steps stop while the demo is paused.
- The level selector retunes a paused demo the same way it retunes a live demo.
- Entering `demo-paused` writes one `Demo paused` record. A resume writes one
  `Demo resumed` record.
- `Settings` lists the new keys.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `browser-gameplay`: the `Control` Pause hotkey, `Space` Resume hotkey, the
  `demo-paused` phase, the pause overlay with the `Resume` button, and the
  admin-only board in the overlay.
- `demo-mode`: the attract demo pauses into `demo-paused` and every demo board
  holds until the resume.
- `client-logging`: the phase table gains the `Demo paused` and `Demo resumed`
  rows.

## Impact

Affected code:

- `apps/pentix-web/src/engine/phases.ts`: the `demo-paused` phase, the
  `isDemoPhase` answer, and the phase label.
- `apps/pentix-web/src/engine/gameReducer.ts`: the pause, resume, and toggle
  targets, the blocked rail steps and swap, and the demo level retune.
- `apps/pentix-web/src/engine/keyMap.ts` and
  `apps/pentix-web/src/games/pentix/useKeyboardControls.ts`: the `Control`
  mapping, the `Space` resume mapping, and the auto-repeat guard.
- `apps/pentix-web/src/engine/logEvents.ts`: the `Demo paused` and
  `Demo resumed` records.
- `apps/pentix-web/src/games/pentix/Game.tsx`,
  `PauseOverlay.tsx`, `Controls.tsx`, `RightPanel.tsx`, `DemoBoard.tsx`,
  `useDemoBoard.ts`, and `Settings.tsx`: the overlay, the admin board, the
  rail hold, and the key hint.
- `apps/pentix-web/src/App.tsx`: the `isAdmin` prop of `Game`.
- `apps/pentix-web/src/App.css`: the pause overlay board and hint styles.
- `tests/pentix-web.test.mjs`: the key map, reducer, phase, and log cases.
- `GLOSSARY.md`: the pause overlay term and the `demo-paused` detail of the
  attract demo term.

Affected systems: the browser gameplay client only. `packages/pentix-core`,
`apps/pentix-server`, storage, the API, and the session replay are untouched.
No new dependency. No storage key changes.

Affected teams: the browser gameplay owner, QA for `tests/pentix-web.test.mjs`,
and the documentation owner.

## Rollback plan

1. Revert the change commit and rebuild the web app. The server, the data file,
   and every stored record stay unchanged.
2. No browser storage key changes, so a rollback needs no data cleanup. The
   paused state lives in page memory only.
3. The `Control` listener holds no state beyond one phase value, so a revert
   returns every phase to the previous set.
