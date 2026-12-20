## MODIFIED Requirements

### Requirement: The `pentix` engine ranks placements by selection branches

`pentix-core` SHALL register a hand-written demo engine with id `pentix`, name `Pentix`, provider `Pentix`, and a non-empty description. The engine SHALL be the registry default and the main board's attract engine. Its `plan` SHALL select one placement from a candidate set and return the action log that reaches it.

The engine SHALL search a graph of action-slot states. A state SHALL be `(row, column, orientationIndex)`, and the start state SHALL be the received position and orientation `0`. From a state, the engine SHALL apply `L`, `R`, `C`, or `A` when every cell fits inside the board and no settled cell blocks it. It SHALL then apply one gravity tick. It SHALL add the next state only when that tick moves the piece down.

From every state, the engine SHALL add three candidate families. The first is `H` to the lowest row of the state's column and orientation. The second is `H` then one `L`, `R`, `C`, or `A`. This family applies only when the hard drop moves the piece down at least one row and every cell fits. Gravity settles the candidate. A hard drop that locks the piece on the spot SHALL add no post-drop action candidate. The third is one `L`, `R`, `C`, or `A` at the state row when the action fits and the following tick would lock the piece. Candidate cells SHALL be the settled cells. The engine SHALL drop a candidate whose occupied cell set equals another candidate's set. The log SHALL be the parent action chain, then `H`, then the optional action, or the parent action chain then the final action. A log SHALL end at `H`, at exactly one `L`, `R`, `C`, or `A` after `H`, or at one final `L`, `R`, `C`, or `A` that the next tick locks. A log SHALL NOT carry a second `H`. For equal cells, rank a log ending at `H` first, one post-drop action second, and a final action last. Within one kind, keep the shorter log. A rotation SHALL use an in-place fit check and SHALL NOT model a wall kick.

For each candidate, the engine SHALL place the piece on a copy of the board. It SHALL remove every full row with the game's row shift. It SHALL then compute these metrics on the resulting board.

- `clearedLineCount` is the number of removed rows.
- `holeCount` counts the empty cells with at least one occupied cell above them in the same column, at any distance.
- `newHoleCount` is `holeCount` of the result minus `holeCount` of the input board. It can be negative.
- A well cell is an empty cell with an occupied cell or a board wall on both sides. No mino lies directly above it.
- A well column is a maximal vertical sequence of consecutive well cells in one column.
- A shallow well is a well column of exactly two cells.
- A deep well is a well column of three or more cells.
- A single well cell is a well column of one cell. It is neither shallow nor deep.
- `deepWellCellCount` adds `N - 2` for every deep well column of length `N`. It counts each well cell with at least two well cells directly above it.
- `shallowWellCount` adds `1` for every shallow well column.
- `gapCount` is `holeCount + deepWellCellCount`. A cell that is both a hole and a deep well cell adds `2`. A shallow well adds no gap.
- `gapDecreaseCount` is the `gapCount` of the input board minus the `gapCount` of the result board. A positive value counts gaps that the candidate removed. A negative value counts gaps that the candidate added.
- `newGapCount` is the `gapCount` of the result board minus the `gapCount` of the input board. It is the opposite of `gapDecreaseCount`. A positive value counts new gaps. A negative value counts removed gaps.
- `holeStackCount` sums, over every hole, the count of occupied cells above that hole in its column.
- `pieceDensityCount` sums, over every final candidate cell that survives the clears, the count of its `4` orthogonal neighbours that are occupied or outside the board. A border neighbour counts as occupied. The metric adds `4` for every final candidate cell that a clear removes. It is the remaining minos density.
- `pieceTopRow` is the smallest row index among the final candidate cells that survive the clears. It is `-1` when every final candidate cell is cleared.
- `pieceBottomRow` is the largest row index among the final candidate cells that survive the clears. It is `-1` when every final candidate cell is cleared.
- `pieceLowestPosition` compares `pieceTopRow` high, then `pieceBottomRow` high.
- `clearedTopRow` is the smallest row index among the removed rows before the removal, or the board height when the candidate clears no row.

The engine SHALL keep the first branch that holds a candidate. Branch pools SHALL be these:

1. Branch 1 holds every candidate whose `newGapCount` is negative.
2. Branch 2 holds every candidate whose `clearedLineCount` is positive and at least the orientation's mino count minus `2`, when branch 1 holds no candidate.
3. Branch 3 runs only when branches 1 and 2 hold no candidate. It holds every remaining candidate with a positive `clearedLineCount` and a `newGapCount` of zero or less.
4. Branch 4 runs only when branches 1, 2, and 3 hold no candidate. It holds every remaining candidate with a positive `clearedLineCount` and a `newHoleCount` of zero or less.
5. Branch 5 runs only when branches 1, 2, 3, and 4 hold no candidate. It holds every remaining candidate with a `newGapCount` of zero or less.
6. Branch 6 runs only when branch 5 holds no candidate. It holds every remaining candidate with a `newHoleCount` of zero or less.
7. Branch 7 holds every remaining candidate.

Every branch SHALL rank its pool with this one sub-branch list, in order. A tied group SHALL pass to the next sub-branch.

1. Max `gapDecreaseCount`.
2. Min `newHoleCount`.
3. Min `newGapCount`.
4. Max `clearedLineCount`.
5. Min `shallowWellCount`.
6. Max `pieceDensityCount`.
7. `pieceLowestPosition`.
8. Min `holeStackCount`.
9. Min `clearedTopRow`.
10. Random choice when every earlier applicable sub-branch ties.

Each branch SHALL skip only these sub-branches:

- Branch 5 SHALL skip sub-branches 3, 4, and 9.
- Branch 6 SHALL skip sub-branches 4 and 9.
- Every other branch SHALL apply every sub-branch.

The engine SHALL expose one ordered sub-branch list and one ranking helper. When the candidate set is empty, `plan` SHALL return the empty log. `plan` SHALL NOT mutate the board, the piece, or the position.

The node tests for this engine SHALL display each compared placement as an ASCII board picture. Each picture SHALL use `#` for an occupied cell and `.` for a free cell, and SHALL keep the board rows in board order.

#### Scenario: A two-cell open well counts as a shallow well

- **GIVEN** a board with a vertical run of two well cells and no deep well cell in that run
- **WHEN** a candidate is scored
- **THEN** the run is one shallow well
- **AND** `shallowWellCount` adds `1`
- **AND** `deepWellCellCount` adds `0`
- **AND** `gapCount` adds `0`

#### Scenario: A run of three or more well cells is a deep well

- **GIVEN** a vertical run of `N` well cells with `N` of at least `3`
- **WHEN** a candidate is scored
- **THEN** the run is one deep well
- **AND** `deepWellCellCount` adds `N - 2`
- **AND** `shallowWellCount` adds `0`

#### Scenario: A gap decrease is the opposite of a new gap count

- **GIVEN** a candidate that lowers the gap count of the board by one
- **WHEN** a candidate is scored
- **THEN** `gapDecreaseCount` is `1`
- **AND** `newGapCount` is `-1`

#### Scenario: The candidate set includes a last-tick pocket

- **GIVEN** a board whose only hole is a bottom-row cell under an overhang, with a clear drop column beside it
- **WHEN** the `pentix` engine plans the one-mino piece
- **THEN** its log ends with `H` and one `R`
- **AND** the piece settles in the pocket
- **AND** the resulting board holds no hole

#### Scenario: A shallow well count breaks a tie after the line count

- **GIVEN** two branch 5 candidates with equal gap decrease count, new hole count, new gap count, and cleared line count
- **WHEN** one candidate has fewer `shallowWellCount` than the other
- **THEN** the engine chooses the candidate with the lower `shallowWellCount`

#### Scenario: Branch 5 skips the constant sub-branches

- **GIVEN** a branch 5 pool where every candidate keeps the gap count and clears no line
- **WHEN** the engine ranks that pool
- **THEN** it skips sub-branches 3, 4, and 9
- **AND** the result equals ranking with only the active sub-branches

#### Scenario: Branch 2 outranks a hole-free one-line clear

- **GIVEN** a board where one candidate clears three rows and adds a hole, and another candidate clears one row and adds no hole
- **WHEN** the `pentix` engine plans
- **THEN** it chooses the three-row clear
- **AND** the result carries the extra hole

#### Scenario: Branch 3 accepts a gap-neutral one-row clear

- **GIVEN** a board where no candidate clears two rows, one candidate clears one row and adds no gap, and another clears no row
- **WHEN** the `pentix` engine plans
- **THEN** it chooses the one-row clear

#### Scenario: Branch 5 prefers the lower piece when no row clears

- **GIVEN** a board where no candidate clears a row and every earlier active sub-branch ties
- **WHEN** two candidates differ in `pieceLowestPosition`
- **THEN** it chooses the candidate with the larger `pieceTopRow`
- **AND** when that ties, it chooses the larger `pieceBottomRow`

#### Scenario: Last branch prefers the fewest holes

- **GIVEN** a board where every candidate adds at least one hole and the candidates add different hole counts
- **WHEN** the `pentix` engine plans
- **THEN** it chooses the candidate with the smallest `newHoleCount`

#### Scenario: A full tie uses the random source

- **GIVEN** a board whose candidates tie on every active sub-branch in their branch
- **WHEN** `Math.random` answers `0`
- **THEN** the engine chooses the first tied candidate
- **AND** when `Math.random` answers a value close to `1`, it chooses the last tied candidate

#### Scenario: A blocked board yields no actions

- **GIVEN** a board on which the piece has no placement
- **WHEN** the `pentix` engine plans
- **THEN** it returns the empty log

#### Scenario: The plan is legal and leaves its inputs unchanged

- **GIVEN** any board with a placement
- **WHEN** the `pentix` engine plans
- **THEN** the log holds only `L`, `R`, `C`, `A`, and `H`
- **AND** the log holds no `T`
- **AND** the log ends at `H`, at one `L`, `R`, `C`, or `A` after `H`, or at one final `L`, `R`, `C`, or `A` that the next tick locks
- **AND** the board, the piece, and the position are unchanged

#### Scenario: A placement test displays its board as ASCII

- **GIVEN** the node test of a branch or a tiebreak
- **WHEN** a reader opens the test
- **THEN** the compared placement appears as rows of `#` and `.`
- **AND** the rows follow board order from top to bottom


