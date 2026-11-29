## MODIFIED Requirements

### Requirement: Users, games, and sessions are stored separately

The system SHALL store users, games, sessions, and high scores as separate
collections. A game's board SHALL be stored as one row-major line of `0` and `1`
characters, with its `width` and `height` in their own columns. A game's piece
sequence and its available piece ids SHALL be stored as base64 strings with one
byte per id. A session row SHALL store its per-piece action strings in one
`|`-separated field, aligned with the game's piece sequence. A demo session row
SHALL omit every `T` code. A human session row SHALL keep every recorded code. A
user record SHALL hold its `type` and its optional demo engine binding as their
own columns. A session record SHALL hold its optional opening level and its
optional demo seed column as their own columns. A high-score record SHALL hold
its session id, user id, user name, user type, score, and achievement date as
their own fields.

#### Scenario: A game persists its compact sequence and board

- **GIVEN** a game with a piece sequence and an empty `12 × 22` board
- **WHEN** it is saved to and reloaded from SQLite storage
- **THEN** its piece sequence is recovered as one ordered list equal to the
  original
- **AND** its board is recovered with every cell in its original state
- **AND** the stored board field holds `264` characters of `0` and `1`
- **AND** the stored piece field holds one byte per id in base64

#### Scenario: A demo session row omits its ticks

- **GIVEN** a demo log with `level` `9`, `seedColumn` `7`, and piece actions
  `LCT` and `HR`
- **WHEN** the log is saved to SQLite storage
- **THEN** its row holds `level` `9` and `seedColumn` `7`
- **AND** its action field holds `LCHR` in one `|`-separated value
- **AND** the row holds no `pieceId` value

#### Scenario: A human session row keeps its ticks

- **GIVEN** a human log whose piece actions hold `LTT` and `RC`
- **WHEN** the log is saved to SQLite storage
- **THEN** its action field holds `LTT|RC`
- **AND** every recorded code appears in the row

#### Scenario: Session actions align with the game sequence

- **GIVEN** a stored session whose action field holds `LCHR`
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

## ADDED Requirements

### Requirement: A new schema version resets game, session, and high-score rows

`createSqliteStorage` SHALL read `PRAGMA user_version` before it creates the
schema. A version below `2` SHALL drop `games`, `game_sessions`, and
`high_scores` before it creates the current tables. The store SHALL then write
version `2`. User rows SHALL survive the reset, and the user column migration
SHALL still run. A file that already reports version `2` SHALL keep its rows. A
new file SHALL drop nothing.

#### Scenario: An older file keeps its users and loses game rows

- **GIVEN** a version `1` file with one user, one game, one session, and one
  high-score row
- **WHEN** `createSqliteStorage` opens the file
- **THEN** the user row survives
- **AND** the game, session, and high-score collections load empty
- **AND** `PRAGMA user_version` reports `2`

#### Scenario: A repeated open keeps the version 2 rows

- **GIVEN** a version `2` file with one user and one game
- **WHEN** `createSqliteStorage` opens the file again
- **THEN** the user and game rows load unchanged
- **AND** no table is dropped

#### Scenario: A new file starts empty at version 2

- **GIVEN** a data file path that does not exist yet
- **WHEN** `createSqliteStorage` opens that path
- **THEN** every collection loads empty
- **AND** `PRAGMA user_version` reports `2`

## REMOVED Requirements

### Requirement: An older database file migrates in place

**Reason**: The new game and session columns are incompatible with the old JSON
columns. The user accepted the loss of existing game and session data. A row
rewrite would keep a shape that no longer matches the compact contract.

**Migration**: Take a data-file backup before the upgrade. The first open by
version `2` keeps user rows and removes the game, session, and high-score rows.
Restore the backup to read the old rows with a previous build.
