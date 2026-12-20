## 1. Rule document and definitions

- [x] 1.1 Update the well definitions in `docs/pentix-demo-engine-rule.md`. Define well cell, well column, shallow well of two cells, deep well of three or more cells, and single well cell.
- [x] 1.2 Define `shallowWellCount` as `1` per shallow well column, and keep `deepWellCellCount` as `N - 2` per deep well column.
- [x] 1.3 Define the signed gap metrics `gapDecreaseCount` and `newGapCount` from the input and result gap counts per design D2.
- [x] 1.4 Replace the seven branch comparator chains with the branch pool table and one ordered sub-branch list. Add the branch skip table of design D4.
- [x] 1.5 Add rule examples for a shallow well, a deep well, a gap decrease, and the skip table.

## 2. Metrics module

- [x] 2.1 Add `gapDecreaseCount`, `newGapCount`, and `shallowWellCount` to `PentixMetrics` in `packages/pentix-core/src/pentix-demo-engine-metrics.ts`.
- [x] 2.2 Compute the gap decrease and the new gap count from the input and result board gap counts per design D2.
- [x] 2.3 Compute the shallow well count as the number of vertical well columns of length two per design D1.
- [x] 2.4 Add `PENTIX_SUB_BRANCHES` with the ten ordered entries of design D4, plus `comparePentixSubBranch` and `rankPentixCandidates`.
- [x] 2.5 Export the new metrics and helpers from `packages/pentix-core/src/index.ts`.

## 3. Engine branch table

- [x] 3.1 Replace the six comparator chains in `pentix-demo-engine.ts` with one branch table of pool condition and skipped sub-branch ids per design D4.
- [x] 3.2 Make `plan` select the first non-empty pool, call `rankPentixCandidates` with the branch skip list, and pick uniformly at random from the returned group.
- [x] 3.3 Confirm the seven pool conditions read `newGapCount` where they used the net gap change.
- [x] 3.4 Keep the candidate generation and dedupe rules unchanged.

## 4. Tests

- [x] 4.1 Cover the shallow well count for runs of one, two, three, and four well cells.
- [x] 4.2 Cover `gapDecreaseCount` and `newGapCount` for a fill, a clear, and a deep well that becomes a hole.
- [x] 4.3 Cover the ten sub-branches and each tie break through `comparePentixSubBranch` and `rankPentixCandidates`.
- [x] 4.4 Cover the branch 5 and branch 6 skip lists.
- [x] 4.5 Recheck the two regression boards in `tests/pentix-core.test.mjs` and update their expected logs or cells to the new rule when needed.

## 5. Specs and validation

- [x] 5.1 Sync `openspec/specs/demo-engines/spec.md` with the new well definitions, metrics, branch pools, and sub-branch list.
- [x] 5.2 Update the engine summary in `docs/foundation.md`.
- [x] 5.3 Run `npm run test` and `npm run lint`.
- [x] 5.4 Run the STE linter on the changed rule document, spec, and foundation text.
