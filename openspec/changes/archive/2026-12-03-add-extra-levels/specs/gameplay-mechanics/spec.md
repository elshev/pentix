## ADDED Requirements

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
