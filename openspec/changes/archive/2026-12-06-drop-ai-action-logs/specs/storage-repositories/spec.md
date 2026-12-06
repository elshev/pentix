## RENAMED Requirements

- FROM: `### Requirement: One session log and one score row can be deleted`
- TO: `### Requirement: One session result and one score row can be deleted`

## MODIFIED Requirements

### Requirement: Users, games, and sessions are stored separately

The system SHALL store users, games, sessions, and high scores as separate
collections. A game's board SHALL be stored as one row-major line of `0` and `1`
characters, with its `width` and `height` in their own columns. A game's piece
sequence and its available piece ids SHALL be stored as base64 strings with one
byte per id. A human session row SHALL store its per-piece action strings in one
`|`-separated field, aligned with the game's piece sequence, and SHALL keep every
recorded code. An AI session row SHALL store its status and the JSON form of its
`GameSessionStatistics` in their own columns, and its action field SHALL be
empty. A non-null `statistics` value SHALL mark an AI result row, and its absence
SHALL mark a human log row. A user record SHALL hold its `type` and its optional
demo engine binding as their own columns. A
session record SHALL hold its optional opening level and its optional demo seed
column as their own columns. A high-score record SHALL hold its session id, user
id, user name, user type, score, and achievement date as their own fields.

#### Scenario: A game persists its compact sequence and board

- **GIVEN** a game with a piece sequence and an empty `12 × 22` board
- **WHEN** it is saved to and reloaded from SQLite storage
- **THEN** its piece sequence is recovered as one ordered list equal to the
  original
- **AND** its board is recovered with every cell in its original state
- **AND** the stored board field holds `264` characters of `0` and `1`
- **AND** the stored piece field holds one byte per id in base64

#### Scenario: An AI session row stores statistics and no actions

- **GIVEN** a finished AI session result with `level` `9`, `seedColumn` `7`, and
  a score of `1200`
- **WHEN** the result is saved to SQLite storage
- **THEN** its row holds `level` `9`, `seedColumn` `7`, and status `game-over`
- **AND** its `statistics` field decodes to the finished statistics
- **AND** its action field is empty
- **AND** the row holds no piece id and no action code

#### Scenario: A human session row keeps its ticks

- **GIVEN** a human log whose piece actions hold `LTT` and `RC`
- **WHEN** the log is saved to SQLite storage
- **THEN** its action field holds `LTT|RC`
- **AND** every recorded code appears in the row
- **AND** its `statistics` and `status` fields stay null

#### Scenario: Human session actions align with the game sequence

- **GIVEN** a stored human session whose action field holds `LCHR`
- **WHEN** the session repository loads that row
- **THEN** it joins the game row and recovers its piece ids
- **AND** the first action string belongs to the first game piece id
- **AND** the second action string belongs to the second game piece id

#### Scenario: Entities live in distinct collections

- **GIVEN** stored users, games, sessions, and high scores
- **WHEN** a consumer lists or fetches one kind of entity
- **THEN** the other kinds are not interleaved into the result

#### Scenario: A user stores its type and engine binding

- **GIVEN** an AI user with `type` `ai` and `engineId` `delphi5`
- **WHEN** the user is saved to and reloaded from storage
- **THEN** both values are recovered unchanged

#### Scenario: A high-score row keeps every field

- **GIVEN** a high-score row with a name, type `ai`, score `900`, and an
  achievement date
- **WHEN** the row is saved to and reloaded from storage
- **THEN** every field is recovered unchanged

### Requirement: SQLite and in-memory implementations share the interface

A SQLite-backed implementation SHALL persist each entity to durable storage and
reload it. An in-memory implementation SHALL provide the same interface for
tests and non-durable runs. Both implementations SHALL round-trip the user
type, the user engine binding, the session opening level, the session seed
column, the AI session status, the AI session statistics, and every high-score
field. Both implementations SHALL enforce the same per-type row limit on
`submit` and `replace`.

#### Scenario: SQLite round-trips entities

- **GIVEN** a SQLite-backed repository with saved entities
- **WHEN** a new repository instance loads from the same database
- **THEN** the loaded entities equal the saved entities
- **AND** every user keeps its `type` and its optional `engineId`
- **AND** every AI session result keeps its status, statistics, `level`, and
  optional `seedColumn`
- **AND** every human session log keeps its actions
- **AND** every high-score row keeps its name, type, score, and date

#### Scenario: In-memory retains nothing across instances

- **GIVEN** an in-memory repository to which entities were saved
- **WHEN** a new instance loads
- **THEN** the loaded collections are empty

#### Scenario: Both stores limit each high-score type

- **GIVEN** a SQLite store and an in-memory store
- **WHEN** each store submits more than 1000 rows of one type
- **THEN** each store holds the best 1000 rows of that type
- **AND** both stores report the same order

### Requirement: One session result and one score row can be deleted

`GameSessionRepository` SHALL expose `delete(sessionId)`, and
`HighScoreRepository` SHALL expose `delete(sessionId)`. Each call SHALL delete the
one row of that id and SHALL answer without an error when the store holds no row of
that id. The delete SHALL remove a human action log and an AI statistics-only
result alike. The SQLite implementation SHALL delete through one statement on
`game_sessions` and one statement on `high_scores`. The in-memory implementation
SHALL drop the entry of the same map. A delete SHALL NOT change any other row, any
table schema, or `PRAGMA user_version`.

The replacement rule of `high-scores` is the one caller. It deletes the older
session result and the older score row of a replayed game.

#### Scenario: The store forgets one human session

- **GIVEN** a store with one human session log and its high-score row
- **WHEN** a caller deletes that session id from both repositories
- **THEN** the store holds no row of that id
- **AND** `load()` answers no entry of that id
- **AND** every other row stays

#### Scenario: The store forgets one AI session result

- **GIVEN** a store with one AI statistics-only session result and its high-score
  row
- **WHEN** a caller deletes that session id from both repositories
- **THEN** the store holds no row of that id
- **AND** every other row stays

#### Scenario: A delete of an absent row answers

- **GIVEN** a store with no session of id `X`
- **WHEN** a caller deletes `X`
- **THEN** the call answers without an error
- **AND** the store keeps every row

#### Scenario: The two implementations agree

- **GIVEN** the in-memory store and a SQLite file with the same rows
- **WHEN** a caller deletes one session id from both stores
- **THEN** both `load()` answers hold the same entries
- **AND** the schema version stays `3`
