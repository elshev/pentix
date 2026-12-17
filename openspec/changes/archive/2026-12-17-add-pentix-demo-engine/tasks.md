# Tasks — add-pentix-demo-engine

## 1. The `pentix` engine module

- [x] 1.1 Add `packages/pentix-core/src/demo-engines/pentix-demo-engine.ts`. It exports `id` `pentix`, `name` `Pentix`, `provider` `Pentix`, the description from design D4, and `plan(board, piece, position)`.
- [x] 1.2 Build the state graph. A state is `(row, column, orientationIndex)`. Start at the received position and orientation `0`. For each action, apply it and then one gravity tick. Add the next state only when that tick moves the piece down.
- [x] 1.3 Add candidates from every state. One candidate is the hard drop. Another is the hard drop plus one `L`, `R`, `C`, or `A`, settled by gravity. Drop a duplicate by occupied cells.
- [x] 1.4 Add the scoring pass in `packages/pentix-core/src/pentix-demo-engine-metrics.ts`. Copy the board, place the cells, remove full rows, and map the surviving cells.
- [x] 1.5 Compute the seven metrics of design D2. A removed piece cell adds `4` to `pieceDensityCount`. A survivor adds its neighbour count. Use `-1` for `pieceTopRow` when no cell survives.
- [x] 1.6 Add the four branches and their comparator chains. Branch 1 requires a positive `clearedLineCount` and compares `holeCount` after the line count. Keep the best tied candidates. Pick one with `Math.random`.
- [x] 1.7 Build the log from the parent action chain, then `H`, then the optional last-tick action. Return `''` when the candidate set is empty. Mutate no input.

## 2. Catalog, contract, and public API

- [x] 2.1 In `demo-engines/index.ts`, import the module and export `pentixDemoEngine`. Append it to `builtInDemoEngines`. Change `NON_SELECTABLE_ENGINE_IDS` to `['pentix', 'random']`.
- [x] 2.2 In `packages/pentix-core/src/index.ts`, add `pentixDemoEngine` to the named exports.
- [x] 2.3 In `demo-engine.ts`, set `DEFAULT_DEMO_ENGINE_ID` to `pentix`.
- [x] 2.4 In `apps/pentix-web/src/engine/gameReducer.ts`, set `MAIN_DEMO_ENGINE_ID` to `pentix` and refresh its comment.
- [x] 2.5 Confirm the server settings schema accepts `delphi5` and rejects `pentix` through `isSelectableDemoEngineId`.
- [x] 2.6 In `session-action.ts`, rename `DemoLastTickMove` to `DemoLastTickAction`. Widen it to `left`, `right`, `clockwise`, and `anticlockwise`. Rename the predicate to `isDemoLastTickAction`.
- [x] 2.7 In `demo-engine-toolkit.ts`, keep one `L`, `R`, `C`, or `A` after the first `H`. Drop everything after that code. Update `actionsToward` to the renamed type and parameter.
- [x] 2.8 Confirm the demo driver and the browser reducer need no change. They already apply the code after `H` before the locking tick.
- [x] 2.9 Build core and run the core suite.

## 3. ASCII placement tests

- [x] 3.1 Add `boardFromAscii` beside `demoInput`. `#` maps to `1` and `.` maps to `0`.
- [x] 3.2 End `expectedDemoEngineIds` with `pentix`. Expect sixteen engines. Confirm `delphi5` is selectable and `pentix` is not.
- [x] 3.3 Add a large-clear fixture in branch 2 with an ASCII picture. Assert the chosen log.
- [x] 3.4 Add a clean-clear fixture in branch 3 with an ASCII picture. Assert the chosen log.
- [x] 3.5 Add a hole-decrease fixture in branch 1 with a one-mino piece. Assert the pocket placement and the `HR` log.
- [x] 3.6 Add a last-branch fixture in branch 5 with an ASCII picture. Assert the chosen log.
- [x] 3.7 Add two tiebreak fixtures. One uses `pieceDensityCount`. One uses `holeStackCount`.
- [x] 3.8 Add a clearing tiebreak fixture. Two candidates clear one row at different heights. The smaller `clearedTopRow` wins.
- [x] 3.9 Add a full-tie test with `withFixedRandom`. Assert two random values choose different logs.
- [x] 3.10 Add the contract test. The log is legal. It ends at `H` or at one action after it. It carries no `T`. The inputs are unchanged.
- [x] 3.11 Build core and run the core suite.
- [x] 3.12 Confirm the default engine and the normalization. `DEFAULT_DEMO_ENGINE_ID` is `pentix`. `defaultDemoEngineIds()` starts with `delphi5`. A stored `pentix` id is dropped.
- [x] 3.13 Add a side-step fixture on `....`, `....`, `.#..`, `....`. Assert the one-mino log is `HR` and the board holds no hole.
- [x] 3.14 Add a large-clear fixture in branch 2. Two candidates clear the same row count. The lower `holeCount` wins.
- [ ] 3.15 Add a last-tick rotation fixture. Only `C` or `A` after `H` reaches the placement.
- [x] 3.16 Extend the adapter tests. `HC` stays `HC`. `HCA` becomes `HC`. `RHHLC` stays `RHL`.
- [ ] 3.17 Add a cave fixture. The piece rotates at a lower row before `H` and settles in the cave.
- [x] 3.18 Add a density fixture. Two candidates clear the same line count. The one that clears more own cells wins.

## 4. Browser and server tests

- [x] 4.1 Change every initial `mainEngineId` expectation from `delphi5` to `pentix`.
- [x] 4.2 Change the swap fixtures to exchange a `delphi5` rail board. Expect `pentix` in the received slot.
- [x] 4.3 Assert that the default rail starts with `delphi5`. Assert that no rail board plays `pentix`.
- [x] 4.4 In the server tests, accept `delphi5` in a settings body and reject `pentix`. Keep the `random` rejection.
- [x] 4.5 Run the web and server suites.

## 5. Documentation and glossary

- [x] 5.1 Add `Hole`, `Hole stack`, and `Piece density` to `GLOSSARY.md`. Each entry has a code name, a definition, and an avoid list.
- [x] 5.2 In `README.md`, change the count to sixteen and name `pentix`. State that the main board opens on `pentix`.
- [x] 5.3 In `docs/foundation.md`, change the count to sixteen and place `pentix` last. Describe its branch rule and last-tick candidates. State the new main engine.
- [x] 5.4 Read the three documents. Confirm that no text still claims fifteen engines, `delphi5` as the main engine, or `pentix` on the rail.
- [x] 5.5 Update `docs/demo-engine-task.md` and the `repository-documentation` delta. The brief allows one `L`, `R`, `C`, or `A` after `H` and keeps the drop-first rule.

## 6. Verification

- [x] 6.1 Run ESLint and fix every finding.
- [x] 6.2 Run all test suites.
- [x] 6.3 Build core, server, and web.
- [x] 6.4 Run ste-lint on each changed spec file. Fix every new hard violation.

