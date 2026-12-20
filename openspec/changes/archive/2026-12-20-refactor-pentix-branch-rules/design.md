# Design: Shallow wells and one sub-branch list for the Pentix engine

## Context

`packages/pentix-core/src/pentix-demo-engine-metrics.ts` owns the placement
metrics and six comparator chains. `pentix-demo-engine.ts` maps seven selection
branches to those chains. The branches repeat orders such as gap count, clears,
density, lowest position, hole stack, and cleared row.

The current well rule counts a deep well cell as a well cell with at least two
well cells above it. A two-cell open well therefore adds no gap. A vertical run
of `N` well cells contributes `max(0, N - 2)` deep cells, and a run of exactly
two cells contributes zero.

`docs/pentix-demo-engine-rule.md` and `openspec/specs/demo-engines/spec.md`
describe both the metrics and the branch chains.

## Goals / Non-Goals

**Goals:**

- Define shallow and deep wells with one vertical-run model.
- Give shallow wells their own metric and sub-branch.
- Replace the branch-specific comparator chains with one ordered sub-branch
  list and a short skip table per branch.
- Keep the seven branch pools and their order.
- Keep the rule document, the spec, the code, and the tests aligned.

**Non-Goals:**

- No change to the seven branch conditions or their order.
- No change to the engine contract, the action log format, or the demo driver.
- No change to other engines, the server, storage, the API, or the browser.
- `gapCount` does not include shallow wells. The shallow count stays a separate
  sub-branch.

## Decisions

### D1. Wells use vertical runs

The rule document defines these terms once:

- **Well cell**: an empty cell with an occupied cell or a board wall on both
  sides and no occupied cell directly above it.
- **Well column**: a maximal vertical sequence of consecutive well cells in one
  column.
- **Shallow well**: a well column of exactly two cells.
- **Deep well**: a well column of three or more cells.
- **Single well cell**: a well column of one cell. It is neither shallow nor
  deep.

Metric values follow the run length `N`:

- `shallowWellCount` adds `1` for every shallow well column.
- `deepWellCellCount` contributes `N - 2` for a deep well column, across all
  deep well columns. This equals the count of cells with at least two well cells
  directly above, so the old deep count and `gapCount` stay unchanged.
- `gapCount` stays `holeCount + deepWellCellCount`. A cell that is a hole and a
  deep well cell still adds `2`.

Why run lengths: a reader counts the run once and applies `1` or `N - 2`.
The term `shallow well` then means one exact shape, and the term `deep well`
means a run that extends the same shape by one or more cells. Counting shallow
well columns matches the name: one shallow well is one column. Counting deep
cells keeps the existing `gapCount` and its deep-cell unit.

### D2. The gap change is one signed difference with two names

The list has both `Max gap decrease count` and `Min new Gap count`. Both read
the same two numbers: `gapCount` of the input board and `gapCount` of the
result board after the lines clear.

1. `gapDecreaseCount` is `gapCount(input board) - gapCount(result board)`. A
   positive value counts gaps that the candidate removed.
2. `newGapCount` is `gapCount(result board) - gapCount(input board)`. It is the
   opposite of `gapDecreaseCount`. A positive value counts new gaps.

The branch pools use `newGapCount`: a negative value means the candidate
removed gaps, and zero or less means it added none.

Both names stay in the ordered list because each names a different intent.
The first rewards removed gaps, and the third penalizes new gaps. Since the two
values are exact negatives, sub-branch 3 never separates candidates that
sub-branch 1 tied. Removing it would not change any choice.

### D3. `newHoleCount` keeps its current meaning

`newHoleCount` stays the result hole count minus the input hole count. It can
be negative. The unified list ranks it low after the gap decrease count. A
candidate that fills two holes and opens one hole ranks below a candidate that
fills one hole and opens none.

### D4. One ordered sub-branch list serves every branch

Every selection keeps its current pool condition. The pool conditions read
`newGapCount`, which is the gap change of the result board:

| Branch | Pool condition |
| --- | --- |
| 1 | `newGapCount < 0` |
| 2 | `clearedLineCount > 0` and `clearedLineCount >= minoCount - 2` |
| 3 | `clearedLineCount > 0` and `newGapCount <= 0` |
| 4 | `clearedLineCount > 0` and `newHoleCount <= 0` |
| 5 | `newGapCount <= 0` |
| 6 | `newHoleCount <= 0` |
| 7 | every remaining candidate |

Each pool ranks by this one sub-branch list, in order:

1. Max `gapDecreaseCount`.
2. Min `newHoleCount`.
3. Min `newGapCount`.
4. Max `clearedLineCount`.
5. Min `shallowWellCount`.
6. Max `pieceDensityCount`, the remaining minos density.
7. `pieceLowestPosition`: `pieceTopRow` high, then `pieceBottomRow` high.
8. Min `holeStackCount`.
9. Min `clearedTopRow`, the removed line closest to the top.
10. Random tie choice.

A sub-branch compares one metric only. When two candidates tie on that metric,
both pass to the next sub-branch. The first sub-branch that separates the
leaders keeps only the better group. Random runs only when every earlier
applicable sub-branch ties.

Branch skip table:

| Branch | Skipped sub-branches | Reason |
| --- | --- | --- |
| 1 | None | All metrics can vary inside the pool. |
| 2 | None | All metrics can vary inside the pool. |
| 3 | None | All metrics can vary inside the pool. |
| 4 | None | All metrics can vary inside the pool. |
| 5 | 3, 4, 9 | Branch 1 is empty and branch 5 has `newGapCount <= 0`, so `newGapCount` and `gapDecreaseCount` are both `0`. No candidate clears a row, so `clearedLineCount` is `0` and `clearedTopRow` is the board height. |
| 6 | 4, 9 | Branches 3 and 4 hold every clearing candidate with `newHoleCount <= 0`, so no candidate in branch 6 clears a row. |
| 7 | None | A clearing candidate with `newHoleCount > 0` can reach this pool. |

Why skip: the skipped metric has the same value on every candidate in the
pool. Comparing it cannot change the survivors.

### D5. One shared comparator module backs all branches

`pentix-demo-engine-metrics.ts` exports:

- The `PentixMetrics` fields for the new counts: `gapDecreaseCount`,
  `newGapCount`, and `shallowWellCount`.
- One ordered `PENTIX_SUB_BRANCHES` list. Each entry carries an `id` and an
  optional `compare` function. The random entry has no compare function.
- One `comparePentixSubBranch(id, left, right)` helper for the unit tests.
- One `rankPentixCandidates(candidates, skipped)` helper that keeps the
  leading group after each active sub-branch. The final list is the random pool.

`pentix-demo-engine.ts` holds one table that maps each of the seven branches to
its pool condition and skipped sub-branch ids. `plan` selects the first non-empty
pool, calls `rankPentixCandidates`, and picks uniformly at random from the
returned group.

Why one list: the branch order and the metric order then have one owner each. A
changed metric order touches one array, and the rule document copies the same
numbered list.

### D6. Metric names in the rule document

`docs/pentix-demo-engine-rule.md` lists the definitions first, then the branch
pool table, then the shared sub-branch list, then the skip table. Each metric
entry states its formula and its unit. The seven branch sections keep only
their pool condition and their skipped ids, so no branch repeats a comparator
chain.

`openspec/specs/demo-engines/spec.md` updates the well definitions, the
metric list, the `pentix` engine candidate comparison requirement, and its
scenarios. `docs/foundation.md` updates the one-line engine summary.

### D7. Evaluation flow

```mermaid
sequenceDiagram
    participant P as plan
    participant G as collectCandidates
    participant B as branch table
    participant R as rankPentixCandidates
    P->>G: collect candidates and metrics
    G-->>P: candidate list
    P->>B: first pool with a candidate
    B->>R: pool and skipped sub-branch ids
    R->>R: apply each active sub-branch in order
    R-->>P: final tied group
    P->>P: choose one at random
```

## Resolved Questions

- `Max gap decrease count` and `Min new Gap count` are the negatives of one
  another. The first rewards removed gaps and ranks high. The second penalizes
  new gaps and ranks low. The branch pools read `newGapCount`, where a negative
  value means removed gaps.
- `shallowWellCount` counts shallow well columns, so one shallow well adds `1`.
- `gapCount` does not include shallow wells. Including them would reward a
  placement that fills one shallow cell and creates a hole. The hole is bad,
  yet the gap count would decrease. Deep wells and holes stay the more
  important gaps.

## Risks / Trade-offs

- [Many boards choose another placement] -> the sub-branch order is new. Update
  the engine tests to the new order and keep the regression boards.
- [The two gap metrics look independent] -> they are exact negatives, so the
  third sub-branch only repeats the first. Tests cover a fill, a clear, and a
  deep well that becomes a hole.
- [A skipped sub-branch hides a difference] -> each skip row states the
  invariant that makes the metric constant. Tests cover each skip.
- [The rule document and the spec drift again] -> the spec cites the shared
  list order and the code holds one array.

## Migration Plan

1. No data migration. Metrics and branches live in code only.
2. Change `pentix-core`, its tests, and the rule document together.
3. Rollback reverts the commit and rebuilds. No stored field names a metric.
4. Run `npm run test` and `npm run lint`. Run the STE linter on the changed
   specs and documents.

