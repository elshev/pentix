# gameplay-mechanics Specification

## Purpose

Define the shared gameplay rules that the engine implements for the active piece. These rules cover movement, rotation with near-wall kicks, gravity ticks that lock and clear, hard drops, scoring, level progression, spawn, and game over.
## Requirements
### Requirement: The active piece can move left and right
The shared `pentix-core` engine SHALL provide a move operation that shifts the active piece one column left or right. The move SHALL succeed only when every occupied cell of the shifted piece is within the board and unoccupied. Otherwise the session SHALL be returned unchanged. A successful move SHALL increment `statistics.actions.moves` by one. A rejected move SHALL leave every statistic unchanged.

#### Scenario: A piece moves into empty space

- **GIVEN** a session whose active piece occupies only empty in-bounds cells one column to the right
- **WHEN** the engine moves the active piece right
- **THEN** the returned session's active piece origin column is one greater
- **AND** the board and the scoring statistics (score, level, cleared lines, and locked blocks) are unchanged
- **AND** `statistics.actions.moves` is one greater

#### Scenario: A piece cannot move through a wall

- **GIVEN** a session whose active piece already touches the left wall
- **WHEN** the engine moves the active piece left
- **THEN** the returned session equals the input session
- **AND** `statistics.actions.moves` is unchanged

#### Scenario: A piece cannot move into a buried cell

- **GIVEN** a session whose active piece would overlap a buried cell one column to the right
- **WHEN** the engine moves the active piece right
- **THEN** the returned session equals the input session
- **AND** `statistics.actions.moves` is unchanged

### Requirement: The active piece rotates with Delphi near-wall kicks
The shared engine SHALL provide a rotate operation that applies the next 90-degree step. Clockwise subtracts `90` and counterclockwise adds `90`, normalized to the piece's rotation mode. If the rotated piece overlaps a wall, the engine SHALL apply a Delphi near-wall kick. For a right collision, the engine SHALL set the origin column to `width - maxX - 1`. For a left collision, the engine SHALL set the origin column to `-minX`. For a top collision, the engine SHALL set the origin row to `-minY`. In those formulas, `minX`, `maxX`, and `minY` are the extremes of the rotated offsets. If the rotated piece still overlaps a wall or a buried cell, the session SHALL be returned unchanged. A rotation that changes the piece, including one that requires a kick, SHALL increment `statistics.actions.rotates` by one. A rejected rotation SHALL leave every statistic unchanged.

#### Scenario: A piece rotates in open space

- **GIVEN** a session whose active piece can rotate in place without collision
- **WHEN** the engine rotates the active piece clockwise
- **THEN** the returned session's active piece angle advances by one clockwise step
- **AND** the board and the scoring statistics (score, level, cleared lines, and locked blocks) are unchanged
- **AND** `statistics.actions.rotates` is one greater

#### Scenario: A piece kicks away from the right wall

- **GIVEN** a session whose active piece would extend past the right wall after rotation
- **WHEN** the engine rotates the active piece
- **THEN** the returned active piece angle is the rotated angle and its origin column is shifted left so the piece is in bounds
- **AND** `statistics.actions.rotates` is one greater

#### Scenario: A blocked rotation leaves the session unchanged

- **GIVEN** a session whose active piece cannot rotate without overlapping a buried cell
- **WHEN** the engine rotates the active piece
- **THEN** the returned session equals the input session
- **AND** `statistics.actions.rotates` is unchanged

### Requirement: A tick steps gravity and settles a resting piece
The shared engine SHALL provide a tick that moves the active piece down one row when the cells below are empty and in bounds. When the piece cannot move down, the engine SHALL lock it into the board and award the lock score. The engine SHALL then clear full lines, update score and level, and spawn the next piece.

#### Scenario: A tick moves the piece down

- **GIVEN** a session whose active piece has empty cells below it
- **WHEN** the engine ticks the session
- **THEN** the returned session's active piece origin row is one greater
- **AND** the board and statistics are unchanged

#### Scenario: A tick locks a resting piece and spawns the next piece

- **GIVEN** a session whose active piece is resting on a buried cell or the bottom
- **WHEN** the engine ticks the session
- **THEN** the returned session's board contains the locked piece's cells
- **AND** the returned session's active piece equals the previous next piece at the default spawn origin
- **AND** the preview cursor advances

### Requirement: A drop moves to the lowest position and defers locking
The shared engine SHALL provide a drop that awards the drop score. The drop SHALL move the active piece to its lowest in-bounds resting position WITHOUT locking it. Move and rotate SHALL remain available after a drop, and the piece SHALL lock on a subsequent tick when it can no longer move down.

#### Scenario: A drop settles the piece without locking it

- **GIVEN** a session whose active piece can fall several rows
- **WHEN** the engine drops the active piece
- **THEN** the returned session's active piece origin is at its lowest valid position
- **AND** the board is unchanged and `status` is still `active`

#### Scenario: A piece locks on the tick after a drop

- **GIVEN** a session whose active piece was dropped and cannot move down
- **WHEN** the engine ticks the session
- **THEN** the returned session's board contains the locked piece's cells
- **AND** the returned session's active piece equals the previous next piece at the default spawn origin

### Requirement: Locking buries the piece and scores by piece points
When a piece locks, the shared engine SHALL bury its cells into the board and add `points × level` to the score. In that expression, `points` is the piece's mino count and `level` is the session's level.

#### Scenario: A lock adds the bury score

- **GIVEN** a session at level `1` whose active piece has `points` `4`
- **WHEN** the engine locks the piece
- **THEN** `statistics.score` increases by `4`

### Requirement: Full lines are cleared and rows shift down
When locking completes one or more rows, the shared engine SHALL remove those rows. The engine SHALL shift every row above them down, and it SHALL preserve each surviving cell's column.

#### Scenario: A completed line is removed

- **GIVEN** a session whose board has every column of a row occupied except the active piece's final cell
- **WHEN** the engine locks the active piece into that row
- **THEN** the returned session's board no longer has that row
- **AND** the rows above it shift down by one
- **AND** `statistics.clearedLines` increases by one

### Requirement: Clearing lines scores by row distance with an empty-field bonus
For each cleared line in a single settle, the shared engine SHALL add `lineIndex × (10 + (height − row)) × level` to the score. In that expression, `lineIndex` is the 1-based position of the line within the settle. `row` is the cleared row's index, and `height` is the board height. If a settle clears the bottom row and leaves the board empty, the engine SHALL add an additional `1000` points.

#### Scenario: Clearing a line scores by its row

- **GIVEN** a session at level `1` whose settle clears one line at row `21` of a `22`-row board
- **WHEN** the engine settles the piece
- **THEN** `statistics.score` increases by `1 × (10 + (22 − 21)) × 1 = 11` plus the lock score
- **AND** `statistics.clearedLines` increases by `1`

#### Scenario: Emptying the field awards a bonus

- **GIVEN** a session whose settle clears the bottom row and leaves the board empty
- **WHEN** the engine settles the piece
- **THEN** `statistics.score` increases by an additional `1000`

### Requirement: Dropping scores by fall distance
The shared engine SHALL add `points × (height − originRow) × level ÷ 10` (integer division) to the score when it drops the active piece. `originRow` is the active piece's origin row at the moment of the drop.

#### Scenario: A drop awards fall-distance score

- **GIVEN** a session at level `1` whose active piece has `points` `3` and origin row `1` on a `22`-row board
- **WHEN** the engine drops the active piece
- **THEN** `statistics.score` increases by `3 × (22 − 1) × 1 ÷ 10 = 6`

### Requirement: Level increases after every 30 locked pieces
The shared engine SHALL track the number of locked pieces as `blocks` and SHALL increase `level` by `1` after every `30` locked pieces, up to a maximum level of `9`.

#### Scenario: Level advances after 30 pieces

- **GIVEN** a session at level `1` that has locked `29` pieces
- **WHEN** the engine locks the next piece
- **THEN** `statistics.level` becomes `2`
- **AND** `statistics.blocks` becomes `30`

### Requirement: Spawn uses the default origin and detects game over
On spawn, the shared engine SHALL set the active piece to the previous next piece at rotation angle `0` and origin row `1`, column `floor(width / 2)`. The engine SHALL advance the preview cursor and SHALL extend the game sequence when needed. If the spawned piece overlaps a buried cell or is out of bounds, the engine SHALL set `status` to `'game-over'`.

#### Scenario: A new piece spawns at the default origin

- **GIVEN** a session that has just settled a piece
- **WHEN** the engine spawns the next piece
- **THEN** the returned session's active piece key equals the previous next piece key
- **AND** its angle is `0` and its origin is row `1`, column `floor(width / 2)`

#### Scenario: A blocked spawn ends the game

- **GIVEN** a session whose spawn cells are already occupied
- **WHEN** the engine tries to spawn the next piece
- **THEN** the returned session's `status` is `'game-over'`

### Requirement: Finished sessions ignore gameplay commands
The shared engine SHALL return a `'game-over'` session unchanged for move, rotate, tick, and drop operations.

#### Scenario: A finished session ignores a tick

- **GIVEN** a session with `status` `'game-over'`
- **WHEN** the engine ticks the session
- **THEN** the returned session equals the input session

### Requirement: The engine records action and per-piece statistics
The shared engine SHALL record gameplay statistics inside the session snapshot. `statistics.actions` SHALL contain `moves`, `rotates`, and `drops` counters. `moves` SHALL count successful left and right moves without distinguishing direction. `rotates` SHALL count successful rotations in either direction. `drops` SHALL count hard-drop operations. A hard drop SHALL be counted whether it moves the active piece down or settles it immediately. `statistics.pieceCounts` SHALL hold a lock count for every `PIECE_CATALOG` piece key and SHALL increment only the count of the piece that locks during a settle. Gravity ticks SHALL NOT be counted as actions. Rejected operations and operations on a session whose status is `'game-over'` SHALL NOT change any counter. A newly created session SHALL start with all counters at zero and with a `0` entry for each of the 29 catalog piece keys.

#### Scenario: Successful moves accumulate a single move count

- **GIVEN** a session whose active piece can move both ways
- **WHEN** the engine moves the active piece left and then right
- **THEN** `statistics.actions.moves` is `2`
- **AND** no separate left or right counters exist in the statistics

#### Scenario: A hard drop is counted whether it moves or settles

- **GIVEN** one session whose active piece has empty cells below it and another whose active piece already rests on the floor
- **WHEN** the engine drops each active piece
- **THEN** both returned sessions have `statistics.actions.drops` one greater than their input session
- **AND** the resting session locks its piece in the same operation

#### Scenario: Gravity does not count as an action

- **GIVEN** a session whose active piece can move down
- **WHEN** the engine ticks the session
- **THEN** the active piece moves down one row
- **AND** `statistics.actions` is unchanged

#### Scenario: A locked piece increments only its own count

- **GIVEN** a session with an active piece of a known key at rest
- **WHEN** the engine locks that piece
- **THEN** `statistics.pieceCounts` for that key is one greater
- **AND** every other piece key keeps its previous count

#### Scenario: A fresh session starts with zeroed counters

- **GIVEN** a newly created session
- **WHEN** its statistics are inspected
- **THEN** `statistics.actions` is `{ moves: 0, rotates: 0, drops: 0 }`
- **AND** `statistics.pieceCounts` contains `0` for every catalog piece key

### Requirement: Extra levels follow the locked-piece thresholds

The shared engine SHALL derive an extra level from `statistics.blocks`. The extra
level SHALL be `0` while `blocks` is below `500`. It SHALL be `1` from `500`
locked pieces, `2` from `1000` locked pieces, and `3` from `1500` locked pieces.
It SHALL stay at `3` above `1500` locked pieces.

One exported rule SHALL answer the extra level of a locked-piece count. The
session snapshot SHALL NOT hold an extra-level field. The extra level SHALL NOT
appear in the session log, the storage row, or an API body. A session at `500`
or more locked pieces SHALL hold `statistics.level` `9`, because the level rises
by one every `30` locked pieces up to `MAX_GAME_LEVEL`.

The extra level SHALL NOT change the score. The lock score, the line-clear score,
and the drop score SHALL keep the multiplier `statistics.level`, which stays `9`
at every extra level. The extra level SHALL NOT change the tick count of a
session either, and the client SHALL keep the interval rule
`1000 − 100 × level` milliseconds.

A caller SHALL NOT set an extra level. The extra level SHALL follow from
`statistics.blocks` alone, so no session factory, level setter, log field, or API
body SHALL take it as an input.

#### Scenario: Extra level 1 starts at the 500th locked piece

- **GIVEN** a session at level `9` with `499` locked pieces
- **WHEN** the engine locks the next piece
- **THEN** the extra level of the session is `1`
- **AND** `statistics.level` is `9` and `statistics.blocks` is `500`

#### Scenario: Each threshold raises the extra level by one

- **GIVEN** sessions with `999`, `1000`, `1499`, `1500`, and `2400` locked pieces
- **WHEN** a caller reads the extra level of each session
- **THEN** the answers are `1`, `2`, `2`, `3`, and `3`

#### Scenario: An extra level keeps the score multiplier

- **GIVEN** a session at level `9` and extra level `1` whose active piece holds `4` minos
- **WHEN** the engine locks that piece
- **THEN** `statistics.score` increases by `36`

#### Scenario: The statistics of a session hold no extra-level field

- **GIVEN** a session with `600` locked pieces
- **WHEN** a caller reads `statistics`
- **THEN** it holds `score`, `level`, `clearedLines`, `blocks`, `actions`, and `pieceCounts`
- **AND** it holds no extra-level key

### Requirement: An extra level removes the small pieces from the draw

When the engine draws a new piece id, it SHALL draw from the catalog pieces whose
mino count is greater than the extra level. At extra level `N` the engine SHALL
NOT draw a piece with `N` or fewer minos. At extra level `0` the engine SHALL draw
from every piece that the game offers.

The rule SHALL apply to every piece that the engine draws while the extra level is
active. A piece that the game sequence already holds SHALL stay, including the
active piece, the preview, and the settled demo seed mino. A recorded piece id of
a session log SHALL replay unchanged, whatever its mino count.

A supplied piece selector can name an id that the extra level forbids. The engine
SHALL answer the first allowed piece id of the game's available piece set. A
supplied selector that names an id outside that available set SHALL still be
refused.

The allowed set SHALL hold at least two pieces for every game. Extra level `3`
leaves `25` catalog pieces, and it leaves the `7` tetromino pieces of a Tetris
game.

#### Scenario: Extra level 1 draws no one-mino piece

- **GIVEN** a game whose available set holds the full catalog and a session at extra level `1`
- **WHEN** the engine draws a piece id
- **THEN** the drawn id is not the id of `1Line`
- **AND** the drawn piece holds at least `2` minos

#### Scenario: Extra level 3 removes three-mino pieces as well

- **GIVEN** a session at extra level `3` whose piece selector answers the id of `3Corner`
- **WHEN** the engine draws a piece id
- **THEN** the drawn id is the first allowed id of the game
- **AND** its piece holds `4` minos

#### Scenario: A preview drawn before the threshold still falls

- **GIVEN** a session at extra level `1` whose `nextPieceKey` is `1Line`
- **WHEN** the engine spawns that piece
- **THEN** the active piece key is `1Line`

#### Scenario: The demo seed mino stays on the board

- **GIVEN** a demo session at extra level `2` with its seeded `1Line` cell
- **WHEN** the engine locks the next piece
- **THEN** the seeded cell stays on the board

#### Scenario: A recorded log replays unchanged

- **GIVEN** an imported log whose piece ids hold `1Line` after `500` locked pieces
- **WHEN** the server replays that log
- **THEN** the replay plays the `1Line` piece at its recorded position
- **AND** the replay answers the recorded score and locked-piece count

