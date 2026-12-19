## Why

The pause overlay can step the main demo replay to any action. To analyze why
the Pentix demo chose a placement, a reviewer needs the `plan()` input of the
selected piece and its chosen final position. Today those values live only in
the engine call and the replay record. A reviewer or an AI cannot read them
beside the rule in `docs/pentix-demo-engine-rule.md`.

## What Changes

- Add two buttons below the demo replay controls in the pause overlay:
  `Copy state` and `Copy AI task`.
- The selected piece is the replay piece at the cursor. Its starting board,
  orientations, and rotation point come from the replay state at the piece
  start.
- `Copy state` copies one pretty JSON object with the three `plan()` inputs:
  `board`, `piece`, and `position`. The text parses back to the same
  `DemoEngineInput`.
- `Copy AI task` copies one task text with three blocks:
  1. the board JSON,
  2. the piece and position JSON,
  3. the chosen final piece position JSON.
  The final position carries the catalog piece id and key, the angle step, the
  rotation point, and the occupied board cells.
- The final position comes from the replay state just before the piece's locking
  tick. A piece that has not locked yet has no final position, so
  `Copy AI task` is disabled for it. `Copy state` still works for that piece.
- The task text names `docs/pentix-demo-engine-rule.md`. It asks whether the
  final position is the best by the rule. It asks why and what fix applies when
  not, and whether the algorithm can improve.
- Add a pure module `apps/pentix-web/src/engine/demoCopy.ts` for the piece
  selection, the final position, and both texts.
- Copying touches only the clipboard. The replay cursor, the live session, and
  the replay record stay unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `browser-gameplay`: the `Copy state` and `Copy AI task` controls in the demo
  pause overlay and their text formats.

## Impact

Affected code:

- `apps/pentix-web/src/engine/demoCopy.ts`: the selected-piece lookup, the
  final-position lookup, and the two text builders.
- `apps/pentix-web/src/games/pentix/PauseOverlay.tsx`: the two buttons, their
  disabled rule, and the clipboard calls.
- `apps/pentix-web/src/App.css`: the copy button row.
- `tests/pentix-web.test.mjs`: the selection, text, and overlay wiring tests.
- `GLOSSARY.md`: the copy terms inside the pause overlay entry.
  `README.md` and `docs/foundation.md`: the browser client text.
  `docs/decisions/README.md`: one index row after the archive.

Affected systems: the browser gameplay client only. `pentix-core`, the server,
the storage, the API, the client log, the replay record, and the demo engine
rule are untouched. No new dependency and no storage key.

Affected teams: the browser gameplay owner, QA for
`tests/pentix-web.test.mjs`, and the documentation owner.

## Rollback plan

1. Revert the change commit and rebuild the web client. Nothing is stored and
   nothing reaches the server.
2. The overlay returns to the replay controls from
   `add-demo-replay-controls` with no copy buttons.
3. No browser storage key changes, so a rollback needs no data cleanup.
