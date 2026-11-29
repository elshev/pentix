## ADDED Requirements

### Requirement: A durable demo row keeps its opening fields and action plan

`DemoRunService` SHALL pass each finished demo session to the repository as a
`SessionActionLog` that carries every applied code, including `T`. The SQLite
implementation SHALL store that log as its `level`, `seedColumn`, and one
`actions` field. The `actions` field SHALL hold the per-piece action strings in
one `|`-separated value, with every `T` code removed. The row SHALL hold no
piece id. The session loader SHALL join the game row and attach each piece id
from the game sequence. It SHALL expand the action strings into the full tick
log before replay. The rebuilt session SHALL equal the session that live
playback reached.

#### Scenario: A stored demo row omits its ticks

- **GIVEN** a finished demo session whose log holds the piece actions `HT`
- **WHEN** the SQLite session repository saves it
- **THEN** its `actions` field holds `H`
- **AND** its row holds the opening `level` and `seedColumn`

#### Scenario: A reload restores the full demo log

- **GIVEN** a stored demo row whose `actions` field holds `LC|HR`
- **WHEN** the session repository loads that row
- **THEN** the returned log starts with the piece actions `LTCT` and `HRT`
- **AND** each action belongs to the matching game piece id

#### Scenario: An empty action plan settles by ticking

- **GIVEN** a stored demo row whose first action string is empty
- **WHEN** the session repository loads that row
- **THEN** the returned first piece holds only `T` codes
- **AND** replay reaches the state that live playback reached

#### Scenario: A stored demo row rebuilds the live session

- **GIVEN** a completed demo run whose game and session rows use the compact
  columns
- **WHEN** a new server loads that store and replays the rows
- **THEN** every rebuilt session equals the session that live playback ended with
  in `status`, `board`, `statistics`, `nextPieceIndex`, `id`, `userId`, and
  `gameId`

#### Scenario: A missing game row fails the load

- **GIVEN** a session row whose `game_id` has no game row
- **WHEN** the session repository loads
- **THEN** it throws a `StorageError` that names the session
