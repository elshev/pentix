## 1. Core history module

- [x] 1.1 Add `packages/pentix-core/src/game-history.ts` with `CompactClearedLine`, `CompactPieceHistoryEntry`, `PIECE_HISTORY_VERSION = 1`, and the placed-grid capture of design D2 and D4. Share the placed grid and full-row scan with `lockAndClear` through `lock-grid.ts`, and share the cell byte through `pieceCellByte` in `compact-game.ts`.
- [x] 1.2 Implement `capturePieceLock(sessionBefore, sessionAfter)`. Return `undefined` unless `statistics.blocks` grew by one. Build the placed grid from the before board and active piece cells, and collect full rows in ascending order. Encode each row as `[row, cells]`, and answer a four-item or five-item tuple.
- [x] 1.3 Implement `encodePieceHistory(entries)` and `decodePieceHistory(value)` per design D3. Build `{ v: 1, e: entries }`, validate the version, and answer `Unsupported piece history version <value>.` for another version.
- [x] 1.4 Export the new types, constant, and functions from `packages/pentix-core/src/index.ts`.

## 2. Game reducer history

- [x] 2.1 Add `readonly history: readonly CompactPieceHistoryEntry[]` to `GameState` in `apps/pentix-web/src/engine/gameReducer.ts`. Add no history field to `DemoBoardState`.
- [x] 2.2 Start the main history empty in `createInitialState` and `startSession`.
- [x] 2.3 Append one entry in `applyAdvance` only when the phase is `demo`. Keep `applyDemoBoardAdvance` free of capture, so rail demo steps record nothing. A player `tick` or `drop` records nothing because the phase is `playing`.
- [x] 2.4 Start the main history empty in `swapBoard`.
- [x] 2.5 Keep the history in `changeLevel`, in `demo-paused`, and in `applyGameSettings`.

## 3. Tests

- [x] 3.1 Cover `capturePieceLock` in `tests/pentix-core.test.mjs`. Cover a lock with no clear and a lock that clears one or two rows. Cover a blocked action with no entry and the byte of a cleared-row piece cell.
- [x] 3.2 Cover `encodePieceHistory` and `decodePieceHistory`: the exact JSON of the design example, a round trip, and the `Unsupported piece history version 2.` error. Cover the rejection of an empty cleared-line list and a non-catalog `pieceId`. Cover the rejection of an `angleStep` of `4` and a negative row.
- [x] 3.3 Cover the reducer in `tests/pentix-web.test.mjs`. Cover a main demo lock entry and no entry for a rail lock or a player lock. Cover no entry on a non-locking tick and an empty history on a new session or a swap. Cover a kept history on a level change. Cover the reset on `replay` and `demoRestart`, and the kept history on a live demo level change.

## 4. Documentation and validation

- [x] 4.1 Add the piece history term to `GLOSSARY.md`.
- [x] 4.2 Update the browser client text in `README.md` and `docs/foundation.md`.
- [x] 4.3 Run `npm run test` and `npm run lint`.
- [x] 4.4 Run the STE linter on the changed spec file and documents.
