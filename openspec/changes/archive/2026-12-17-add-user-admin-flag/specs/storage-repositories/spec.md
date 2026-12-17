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

A user record SHALL also hold its admin flag as the `is_admin` column. The column
SHALL be `INTEGER NOT NULL DEFAULT 0`, and the store SHALL write `0` for `false`
and `1` for `true`. A loaded value outside `0` and `1` SHALL throw a
`StorageError`.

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

#### Scenario: A user stores its admin flag

- **GIVEN** a user with `isAdmin` `true`
- **WHEN** the user is saved to and reloaded from SQLite storage
- **THEN** its `is_admin` column holds `1`
- **AND** the reloaded user reports `isAdmin` `true`

#### Scenario: A bad admin flag value is rejected

- **GIVEN** a `users` row whose `is_admin` column holds `2`
- **WHEN** the user repository loads that row
- **THEN** it throws a `StorageError`

#### Scenario: A high-score row keeps every field

- **GIVEN** a high-score row with a name, type `ai`, score `900`, and an
  achievement date
- **WHEN** the row is saved to and reloaded from storage
- **THEN** every field is recovered unchanged

### Requirement: A new schema version resets game, session, and high-score rows
The SQLite store SHALL create the current tables and SHALL write `PRAGMA user_version = 6` on every open. It SHALL NOT repair the shape of an existing table. `scripts/migrate-db.mjs` SHALL add a missing `user_settings.updated` column, SHALL add a missing `users.is_admin` column, SHALL keep every row, and SHALL drop no table. An open of a version `6` file SHALL keep every row. An open of a new file SHALL drop nothing.

#### Scenario: A version 4 file gains the update column

- **GIVEN** a version `4` file with one user and one settings document
- **WHEN** the migration script runs on that file and `createSqliteStorage` opens
  it
- **THEN** the user and the settings document load unchanged
- **AND** the document reports `updated` `null`
- **AND** the user reports `isAdmin` `false`
- **AND** `PRAGMA user_version` reports `6`

#### Scenario: A version 5 file gains the admin column

- **GIVEN** a version `5` file with one user
- **WHEN** the migration script runs on that file and `createSqliteStorage` opens
  it
- **THEN** the user loads unchanged
- **AND** the user reports `isAdmin` `false`
- **AND** `PRAGMA user_version` reports `6`

#### Scenario: A repeated open keeps the version 6 rows

- **GIVEN** a version `6` file with one user, one game, and one settings document
- **WHEN** `createSqliteStorage` opens the file again
- **THEN** the user, game, and settings rows load unchanged
- **AND** the store drops no table

#### Scenario: A new file starts empty at version 6

- **GIVEN** a data file path that does not exist yet
- **WHEN** `createSqliteStorage` opens that path
- **THEN** every collection loads empty
- **AND** `PRAGMA user_version` reports `6`
