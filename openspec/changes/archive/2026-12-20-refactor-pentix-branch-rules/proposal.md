## Why

The `pentix` engine has one comparator chain per selection branch. Many
sub-branches repeat with a different order, so the rule document and the code
grow apart. The rule also has no metric for a two-cell open well, so a two-deep
well is never preferred for filling.

## What Changes

- Redefine the well metrics around a vertical **well column**:
  - A well column is a maximal vertical run of well cells in one column.
  - A **shallow well** is a well column of exactly two cells.
  - A **deep well** is a well column of three or more cells. Its deep cell count
    stays the count of cells below the top two cells.
  - `shallowWellCount` counts shallow well columns, one per shallow well.
- State the gap change with two signed metrics:
  - `gapDecreaseCount` is the input `gapCount` minus the result `gapCount`. A
    positive value counts removed gaps.
  - `newGapCount` is the result `gapCount` minus the input `gapCount`. A
    positive value counts new gaps.
- Replace the branch-specific comparator chains with one ordered list of ten
  sub-branches:
  1. Max `gapDecreaseCount`
  2. Min `newHoleCount`
  3. Min `newGapCount`
  4. Max `clearedLineCount`
  5. Min `shallowWellCount`
  6. Max `pieceDensityCount`
  7. `pieceLowestPosition`
  8. Min `holeStackCount`
  9. Min `clearedTopRow`
  10. Random tie choice
- Keep the seven selection branches. Each branch skips the sub-branches that
  cannot change its pool:
  - Branch 5 skips `newGapCount`, `clearedLineCount`, and `clearedTopRow`.
  - Branch 6 skips `clearedLineCount` and `clearedTopRow`.
  - Every other branch applies the full list.
- Update `docs/pentix-demo-engine-rule.md`, the `demo-engines` spec, the engine
  code, and the engine tests to one shared sub-branch table.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `demo-engines`: the well definitions, the new gap metrics, and the unified
  sub-branch order with the per-branch skip table.

## Impact

Affected code:

- `packages/pentix-core/src/demo-engines/pentix-demo-engine.ts`: the well and
  gap metrics, the shallow well count, and one shared sub-branch chain.
- `packages/pentix-core/src/pentix-demo-engine-metrics.ts`: the new metric
  fields, the shallow well count, and the shared comparator list.
- `packages/pentix-core/src/index.ts`: exports the updated metrics and
  comparators.
- `docs/pentix-demo-engine-rule.md`, `openspec/specs/demo-engines/spec.md`, and
  `docs/foundation.md`: the definitions, the metric list, and the branch table.
- `tests/pentix-core.test.mjs`: shallow well cases, removed and new gap cases,
  the unified order, and the skip table.

Affected systems: `pentix-core` and the rule document. The server, storage, the
API, the browser client, and the other demo engines are untouched. No new
dependency.

Affected teams: the `pentix-core` owner, QA for `tests/pentix-core.test.mjs`,
and the documentation owner.

## Rollback plan

1. Revert the change commit and rebuild `pentix-core`.
2. The engine returns to the per-branch comparator chains and the old gap
   metric. No stored record names a metric or a branch.
3. No data migration and no browser storage change are needed.
