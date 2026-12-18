## Why

The attract demo on the main board keeps no history of locked pieces. A later
step-by-step replay needs one compact record per lock to restore a cleared
line, its mino colours, and the locked piece. This change stores that history. It
adds no replay display and no step control yet.

## What Changes

- The main board keeps a compact piece history while it runs the attract demo.
  The rail demo boards and player games record nothing.
- One entry belongs to one locked piece and holds its final placement and the
  cleared lines with their mino colours.
- The entry is a small JSON tuple: `[pieceId, angleStep, row, column]`. A lock that
  clears lines carries a fifth item: `[row, cells]` per cleared row. `cells` is
  base64 with one byte per column, and byte `pieceId + 1` is a mino colour.
- The stored document carries a version: `{"v":1,"e":[...]}`. A reader rejects
  any version other than `1`.
- A new core module `packages/pentix-core/src/game-history.ts` captures one
  entry from a lock and encodes and decodes the versioned document.
- A new demo session starts with an empty history. A board swap starts the new
  main history empty. A level change keeps the history. The history stays while
  the demo is paused.
- The history is not stored, not sent to the server, and not logged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `browser-gameplay`: the compact piece history of the main demo board and its
  versioned JSON document.

## Impact

Affected code:

- `packages/pentix-core/src/game-history.ts`: the compact entry type, the
  capture of one lock, and the versioned encode and decode.
  `packages/pentix-core/src/lock-grid.ts`: the placed grid and full-row scan
  shared with `lockAndClear`. `packages/pentix-core/src/compact-game.ts`: the
  shared `pieceCellByte` rule. `packages/pentix-core/src/index.ts` exports the
  public values.
- `apps/pentix-web/src/engine/gameReducer.ts`: the main history state, the
  append on a demo lock, and the reset on a new session and on a swap.
- `tests/pentix-core.test.mjs` and `tests/pentix-web.test.mjs`: the capture,
  codec, reducer, and version cases.
- `GLOSSARY.md`: the piece history term. `README.md` and `docs/foundation.md`:
  the browser client text. `docs/decisions/README.md`: one index row after the
  archive.

Affected systems: `pentix-core` gains one pure helper module, and the browser
client gains the history state. The server, storage, the API, the session
replay, and the pause overlay are untouched. No new dependency. No stored field
and no storage key.

Affected teams: the `pentix-core` owner, the browser gameplay owner, QA for the
two test files, and the documentation owner.

## Rollback plan

1. Revert the change commit and rebuild. The history lives in page memory
   only, so no stored record and no API body carries it.
2. A revert removes the piece history and returns the reducer state to its
   previous shape.
3. No browser storage key changes, so a rollback needs no data cleanup.
