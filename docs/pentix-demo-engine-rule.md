# Pentix demo engine rule

## Definitions

- `wellCell` — an empty cell with occupied minos on the left and right. A board wall counts as an occupied mino. There is no mino directly above the cell.
- `deepWellCell` — a `wellCell` with at least two `wellCell` cells directly above in the same column. No occupied cell lies between them.
- `hole` — an empty cell with a mino above it in the same column. The mino does not need to be directly above.
- `holeStack` — the count of minos above a hole in the same column. The minos do not need to be contiguous.

## Metrics

### `holeCount`

`holeCount` is the number of `hole` cells on the board.

### `holeStackCount`

`holeStackCount` sums, over every `hole`, the count of minos above it in the same column.

### `deepWellCellCount`

`deepWellCellCount` is the number of `deepWellCell` cells on the board.

### `gapCount`

`gapCount` is `holeCount + deepWellCellCount`.

One cell can be both a `hole` and a `deepWellCell`. Such a cell adds `2` to `gapCount`.

### `newHoleCount` and `newGapCount`

`newHoleCount` is `holeCount(result) - holeCount(input)`.

`newGapCount` is `gapCount(result) - gapCount(input)`.

Both values use the board after the line clears.

### `pieceDensityCount`

The algorithm:

1. Put the piece at the candidate position.
2. Remove all full lines, as in the game.
3. For every removed piece mino, add `4` to `pieceDensityCount`.
4. For every remaining piece mino, add the count of its orthogonal non-empty neighbours.
5. A cell outside the board counts as non-empty.

If every piece mino is removed, `pieceDensityCount` is `4 × minoCount`.

### `pieceLowestPosition`

Compare candidates by position on the board. The lowest position wins:

1. First compare `pieceTopRow`. A larger row wins.
2. If `pieceTopRow` is equal, compare `pieceBottomRow`. A larger row wins.

`pieceTopRow` is the smallest row of the surviving piece minos.

`pieceBottomRow` is the largest row of the surviving piece minos.

When no piece mino survives, both values are `-1`.

### `clearedLineCount`

`clearedLineCount` is the number of removed full rows.

### `clearedTopRow`

`clearedTopRow` is the smallest row index among the removed rows before the removal. It is the board height when no row is removed. A smaller value wins. This is the removed line closest to the top.

## Graph-based candidate search

A piece can enter a pocket or a cave from the side. A plain drop from the top does not find those placements. Use a state graph to find every final placement.

A state is `(row, column, orientationIndex)`:

- `row` and `column` are the rotation point on the board.
- `orientationIndex` points into `piece`.
- The start state is the received `position` and orientation `0`.

Graph expansion:

1. For each state, try `L`, `R`, `C`, and `A`.
2. Apply the action when every cell fits inside the board and no settled cell blocks it.
3. Apply one gravity tick, because the demo driver applies Action then Tick.
4. Add the next state only when the tick moves the piece down.
5. When the tick would lock the piece, add no next state. The action can still end the log at that state when candidate step 3 accepts it.

Candidate generation:

1. From every state, add the hard-drop candidate. `H` drops the piece to the lowest row of the state's column and orientation.
2. From every state whose hard drop moves the piece down at least one row, also try `H` followed by one last-tick action: `L`, `R`, `C`, or `A`. Apply that action when every cell fits. A hard drop that locks the piece on the spot adds no post-drop action.
3. From every state, try `L`, `R`, `C`, and `A` at the state row. When the action fits and the following tick would lock the piece, add the cells at that row. Use the parent action chain plus that action as the log.
4. Let gravity settle every hard-drop and post-drop candidate. An action-ending candidate is already at rest when the next tick locks it.
5. Keep the parent action chain, `H`, and the optional last-tick action. For an action-ending candidate, keep the parent chain and the final action. The driver supplies the ticks.
6. Exclude duplicate final placements by their occupied cell set.
7. When two candidates have the same cells, prefer a log that ends at `H`. Next prefer a trailing action after `H`, then a final action. Between logs of the same kind, keep the shorter log.

Example cave:

```
....
.#..
#...
#...
```

A piece dropped from the top may stop on the roof. A move or rotation at a lower row can enter the cave from the side. The graph reaches that placement. A top-only drop search does not.

Limits:

- A rotation uses an in-place fit check. The contract exposes no wall-kick rule, so a rotation that needs a kick adds no state.
- The graph holds at most `height × width × orientationCount` states. On the default board it holds at most `22 × 12 × 4 = 1056` states.
- Each state adds at most five candidates.

## Comparing candidates

Branches run in order. The first branch with at least one candidate wins. Later branches do not run. Inside one branch, run the sub-branches in order until one candidate remains. A final tie picks a candidate at random.

### Branch 1 — `newGapCount < 0`

The candidate reduces `gapCount` after the line clears.

Sub-branches:

1. `gapCount` low on the resulting board.
2. `clearedLineCount` high.
3. `pieceDensityCount` high.
4. `pieceLowestPosition`: the lowest position wins.
5. `holeStackCount` low.
6. `clearedTopRow` low, closest to the top.
7. Random.

### Branch 2 — `clearedLineCount > 0` and `clearedLineCount >= minoCount - 2`

Sub-branches:

1. `clearedLineCount` high.
2. `gapCount` low.
3. `pieceDensityCount` high.
4. `pieceLowestPosition`: the lowest position wins.
5. `holeStackCount` low.
6. `clearedTopRow` low.
7. Random.

### Branch 3 — `clearedLineCount > 0` and `newGapCount <= 0`

This branch runs only when branch 1 and branch 2 are empty. Branch 1 already takes every candidate with `newGapCount < 0`, so this branch has `newGapCount == 0`.

Sub-branches:

1. `clearedLineCount` high.
2. `pieceDensityCount` high.
3. `pieceLowestPosition`: the lowest position wins.
4. `holeStackCount` low.
5. `clearedTopRow` low.
6. Random.

### Branch 4 — `clearedLineCount > 0` and `newHoleCount <= 0`

This branch handles a candidate that keeps the hole count but increases `gapCount`.

Sub-branches:

1. `clearedLineCount` high.
2. `gapCount` low.
3. `pieceDensityCount` high.
4. `pieceLowestPosition`: the lowest position wins.
5. `holeStackCount` low.
6. `clearedTopRow` low.
7. Random.

### Branch 5 — `newGapCount <= 0`

This branch runs only when branches 1, 2, 3, and 4 are empty. It holds no candidate with a line clear. Branch 1 already removed every candidate with `newGapCount < 0`, so this branch has `newGapCount == 0`.

Sub-branches:

1. `holeCount` low.
2. `pieceLowestPosition`: the lowest position wins.
3. `pieceDensityCount` high.
4. `holeStackCount` low.
5. Random.

### Branch 6 — `newHoleCount <= 0`

This branch runs only when branch 5 is empty, so `gapCount` increased while `holeCount` did not.

Sub-branches:

1. `gapCount` low.
2. `pieceDensityCount` high.
3. `pieceLowestPosition`: the lowest position wins.
4. `holeStackCount` low.
5. Random.

### Branch 7 — last branch, `newHoleCount > 0`

Sub-branches:

1. `holeCount` low.
2. `gapCount` low.
3. `pieceDensityCount` high.
4. `pieceLowestPosition`: the lowest position wins.
5. `holeStackCount` low.
6. Random.

## Tests

The node tests for this engine must show each compared placement as an ASCII board picture.

Use `#` for an occupied cell and `.` for an empty cell. Keep rows in board order from top to bottom.

Cover at least:

- All holes below a mino, not only the adjacent one.
- A `wellCell` at the board edge.
- A depth-3 open well and a depth-6 open well.
- A covered well.
- A cell counted as both `hole` and `deepWellCell`.
- Each branch of the comparator.
- `pieceLowestPosition` with equal `pieceTopRow` and different `pieceBottomRow`.
- A last-tick action that enters a pocket.
- A final action without a hard drop that enters a side hole and lowers the gap count.
- An empty board ending at `H`.
- A blocked board returning an empty log.

