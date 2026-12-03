## 1. Core level rules

- [x] 1.1 Add `EXTRA_LEVEL_BLOCK_COUNTS` (`[500, 1000, 1500]`) and `MAX_EXTRA_LEVEL` (`3`) to `packages/pentix-core/src/session.ts` beside `MAX_GAME_LEVEL`.
- [x] 1.2 Add `extraLevelForBlockCount(blocks)` to `session.ts`. It answers the number of thresholds that `blocks` reaches, `0` below `500`, and it stops at `MAX_EXTRA_LEVEL`.
- [x] 1.3 Add `formatLevelLabel(level, extraLevel)` to `session.ts`. It answers `${level}` at extra level `0` and `${level}.${extraLevel}` above it.
- [x] 1.4 Add `drawablePieceIdsForExtraLevel(extraLevel)` to `packages/pentix-core/src/catalog.ts`. It answers the ids of the `PIECE_CATALOG` pieces whose `offsets.length` is greater than `extraLevel`.
- [x] 1.5 Export `EXTRA_LEVEL_BLOCK_COUNTS`, `MAX_EXTRA_LEVEL`, `extraLevelForBlockCount`, `formatLevelLabel`, and `drawablePieceIdsForExtraLevel` from `packages/pentix-core/src/index.ts`.

## 2. Narrow the piece draw

- [x] 2.1 Add the optional `allowedPieceIds` parameter to `ensurePentixGamePieceAtIndex` in `packages/pentix-core/src/game.ts` and to its private `createPieceSelector`.
- [x] 2.2 Draw at random from the intersection of `game.availablePieceIds` and `allowedPieceIds`, and answer the first allowed id when a caller's selector names a forbidden id. Keep the existing refusal of an id outside `game.availablePieceIds`.
- [x] 2.3 Add the optional `allowedPieceIds` parameter to `advanceSpawn` in `session.ts` and pass it to `ensurePentixGamePieceAtIndex`.
- [x] 2.4 In `settle` of `packages/pentix-core/src/session-engine.ts`, answer the extra level of the next `blocks` value and pass `pieceIdsForExtraLevel(extraLevel)` through `spawn` to `advanceSpawn`.

## 3. Client readout

- [x] 3.1 In `apps/pentix-web/src/games/pentix/Controls.tsx`, add one `controls__level-readout` span as the first grid item of `.controls__levels`. It shows `levelReadout(level, extraLevel)` from `apps/pentix-web/src/engine/levelReadout.ts`.
- [x] 3.2 In `apps/pentix-web/src/games/pentix/Game.tsx`, answer `extraLevelForBlockCount(session.statistics.blocks)` and pass it to `Controls` as `extraLevel`.
- [x] 3.3 In `apps/pentix-web/src/App.css`, add the `controls__level-readout` rule. It spans every column of the level grid and keeps the ten buttons on the row below.

## 4. Tests

- [x] 4.1 In `tests/pentix-core.test.mjs`, test `extraLevelForBlockCount` at `0`, `499`, `500`, `999`, `1000`, `1499`, `1500`, and `2400`.
- [x] 4.2 Test that `formatLevelLabel` answers `9` at extra level `0` and `9.1`, `9.2`, and `9.3` above it.
- [x] 4.3 Test that a settle at `499` locked pieces answers `blocks` `500`, level `9`, and extra level `1`, and that the lock score keeps the level `9` multiplier.
- [x] 4.4 Test the draw at extra level `1`, `2`, and `3`. A pinned selector that names a forbidden id answers the first allowed id, and the drawn piece holds more minos than the extra level.
- [x] 4.5 Test that a preview drawn before the threshold still spawns and that the demo seed mino stays on the board.
- [x] 4.6 Test that an extra level keeps a stored piece id. A sequence that holds `1Line` keeps it, a new draw answers the first allowed id, and no stored index is rewritten.
- [x] 4.7 In `tests/pentix-web.test.mjs`, test `levelReadout` at extra level `0` to `3` and at `499` and `500` locked pieces, and assert the level-button bounds hold ten values.
- [x] 4.8 In `tests/pentix-web.test.mjs`, test that `+` and the level 9 button keep level `9` and the extra level.

## 5. Documentation

- [x] 5.1 Add the `Extra level` term to `GLOSSARY.md` with the three thresholds, the piece rule, and the label form. Extend the `Level` entry to name the extra level rule and to keep the level `9` cap for a stored level.
- [x] 5.2 Update the level sentence of `README.md` (the scoring paragraph), so it states the three extra levels and the removed piece sizes.
- [x] 5.3 Confirm that `docs/foundation.md` and `docs/decisions/README.md` hold no level claim which the change invalidates, and update any that exists.

## 6. Verification

- [x] 6.1 Run `npm run build` and confirm that `pentix-core`, `pentix-server`, and `pentix-web` compile.
- [x] 6.2 Run `npm run lint` and confirm that no rule fails.
- [x] 6.3 Run `npm test` and confirm that the three test files pass.
- [x] 6.4 Run `python .cline/skills/asd-ste100/scripts/ste-lint.py openspec/changes/add-extra-levels/proposal.md openspec/changes/add-extra-levels/design.md openspec/changes/add-extra-levels/specs/gameplay-mechanics/spec.md openspec/changes/add-extra-levels/specs/browser-gameplay/spec.md openspec/changes/add-extra-levels/specs/client-structure/spec.md` and confirm that no new hard violation remains.
