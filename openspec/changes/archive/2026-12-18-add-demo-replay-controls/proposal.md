## Why

The piece history from `add-demo-piece-history` records one entry per locked
piece. It holds the final placement and the cleared rows, but not the applied
action codes. A control that moves one action back or forward needs the applied
code sequence of the main attract demo.

The pause overlay admin board is also a still image. An operator can see the
frozen demo but cannot step through it.

## What Changes

- Add one main-demo replay record with three parts: a baseline session snapshot,
  the applied action codes, and the start offsets of each piece.
- The baseline is the main demo session at step `0`. A new demo uses its fresh
  seeded session. A board swap uses the arriving session.
- The action string records every applied main demo code, including `T` ticks.
  The record appends one code for each applied step. A `null` action adds
  nothing. A blocked code stays in the record, because the record is the
  transcript of the plan.
- A step that spawns the next piece adds a new piece start offset at the current
  action count.
- Only the main attract demo records. Rail demo steps, player moves, player
  ticks, and player drops append nothing. The record stays through a pause and a
  level change.
- Add a pure replay view module. It replays the record from its baseline through
  the shared `applySessionAction` engine call. It builds a checkpoint session at
  each piece start and answers the session at any action count.
- In `demo-paused`, the admin board starts at the live end of the record, so it
  shows the current game state. Four buttons sit below the board:
  - `<` moves back one action.
  - `<<` moves to the current piece start, or the previous piece start when the
    cursor is already at the current piece start.
  - `>` moves forward one action.
  - `>>` moves to the next piece start.
- Each click moves the cursor and refreshes the board. The buttons follow the
  cursor bounds and disable at the ends.
- The replay is a view. The phase, the live session, the live statistics, and
  the record stay unchanged. `Resume` returns the live demo.
- Non-admin users, guest pages, and player pauses keep the current overlay with
  no replay controls.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `browser-gameplay`: the main-demo replay record and the four replay controls
  on the demo pause admin board.

## Impact

Affected code:

- `apps/pentix-web/src/engine/demoReplay.ts`: the new pure record, navigation,
  and replay view module.
- `apps/pentix-web/src/engine/gameReducer.ts`: `GameState.demoReplay`, its
  creation, reset, and append rules, and the replay code passed with each main
  demo step.
- `apps/pentix-web/src/games/pentix/PauseOverlay.tsx`: the replay cursor, the
  four buttons, and the replay board view.
- `apps/pentix-web/src/games/pentix/Game.tsx`: the main game and replay record
  passed to the overlay.
- `apps/pentix-web/src/App.css`: the replay control row.
- `tests/pentix-web.test.mjs`: record, navigation, reconstruction, reducer, and
  overlay tests.
- `GLOSSARY.md`: the demo replay term. `README.md` and `docs/foundation.md`:
  the browser client text. `docs/decisions/README.md`: one index row after the
  archive.

Affected systems: the browser gameplay client only. `pentix-core` gains no
change. The server, storage, the API, and the client log are untouched. No new
dependency and no storage key.

Affected teams: the browser gameplay owner, QA for `tests/pentix-web.test.mjs`,
and the documentation owner.

## Rollback plan

1. Revert the change commit and rebuild the web client. The record lives in
   page memory only, so no stored row and no API body carries it.
2. The overlay returns to the read-only admin board from `add-pause-overlay`.
3. No browser storage key changes, so a rollback needs no data cleanup.
