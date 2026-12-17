# storage-repositories Specification

## Purpose
Define the engine-agnostic persistence contract for users, games, and sessions. The contract has durable SQLite and non-durable in-memory implementations. `PentixServer` reloads them at startup and writes to them on every successful state change.
## Requirements
### Requirement: Engine-agnostic repository interfaces for each entity

The server SHALL define repository interfaces for users, password credentials,
authentication sessions, user settings, games, sessions, and high scores. Those
interfaces expose create, read, and save operations, where needed, without
referencing any specific storage engine. Application code SHALL depend only on
these interfaces.

A credential interface SHALL read the stored hash of one user and write that
value. An authentication session interface SHALL insert one row, find one row by
its token hash, delete one row, and delete every expired row. A user settings
interface SHALL find the document of one user and replace that document. None of
these interfaces SHALL expose a storage engine type to its caller.

#### Scenario: Application code depends on interfaces, not engines

- **GIVEN** the server's persistence layer
- **WHEN** the HTTP or lifecycle code stores or loads an entity
- **THEN** it calls a repository interface method
- **AND** no concrete storage engine appears in that code path

#### Scenario: A high-score row reads and writes through its interface

- **GIVEN** the server's storage bundle
- **WHEN** the high-score service loads, submits, or replaces rows
- **THEN** it calls `HighScoreRepository` methods
- **AND** no SQLite or in-memory type appears in that code path

#### Scenario: The credential and the token read through their interfaces

- **GIVEN** the server's storage bundle
- **WHEN** a login reads a credential and an authenticated request reads a token
- **THEN** each call names a repository interface method
- **AND** no SQLite or in-memory type appears in that code path

#### Scenario: A settings document reads and writes through its interface

- **GIVEN** the server's storage bundle
- **WHEN** a settings read or replace runs
- **THEN** it calls a `UserSettingsRepository` method
- **AND** no SQLite or in-memory type appears in that code path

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

### Requirement: The server loads retained entities on startup

On startup the server SHALL load previously persisted users, games, and sessions from the configured repository so retained entities are available without being recreated.

#### Scenario: Previously created users survive a restart

- **GIVEN** a server configured with a durable repository has created a user
- **WHEN** the server restarts and loads from the same repository
- **THEN** `GET /v1/users` returns the previously created user

#### Scenario: A missing database starts empty

- **GIVEN** a durable repository whose database file does not yet exist
- **WHEN** the server starts
- **THEN** no retained entities are loaded and the server starts successfully

### Requirement: State-changing operations are persisted

The server SHALL persist through the matching repository after every successful state-changing operation (creating a user, game, or session, and each gameplay mutation).

#### Scenario: A created entity is durable

- **GIVEN** a durable server
- **WHEN** a client creates a user, game, or session
- **THEN** the entity is retrievable after a restart
- **AND** its identity and relationships are preserved

### Requirement: The SQLite store uses write-ahead logging and normal synchronization

The SQLite implementation SHALL set `PRAGMA journal_mode = WAL` and `PRAGMA synchronous = NORMAL` when it opens a writable data file. It SHALL read both values back before it creates the schema or applies a migration. It SHALL fail startup with a `StorageError` that names the data file when the mode is not `wal` or the level is not `1`. The store SHALL report the active values through `pragmas()` on the object that `createSqliteStorage` returns. The setting SHALL apply to a new file and to an existing file. The store SHALL keep its rows across a close and a reopen, and a missing file SHALL start empty. The store SHALL accept the `-wal` and `-shm` sidecar files that the mode creates. A crash or power loss MAY lose the most recent commits, and the reopened database SHALL NOT contain corrupt pages.

#### Scenario: A new file opens in WAL mode with normal synchronization

- **GIVEN** a data file path that does not exist yet
- **WHEN** `createSqliteStorage` opens that path
- **THEN** `storage.pragmas()` reports `journalMode` `wal` and `synchronous` `1`
- **AND** a separate connection reports `journal_mode` `wal`
- **AND** the store loads empty collections

#### Scenario: An older file moves to WAL mode and keeps its rows

- **GIVEN** a SQLite file in rollback-journal mode that holds a user row
- **WHEN** `createSqliteStorage` opens that file
- **THEN** `PRAGMA journal_mode` reports `wal`
- **AND** the store still returns the user row

#### Scenario: A reopen keeps the rows and the settings

- **GIVEN** a store that saved a game and a session log
- **WHEN** the store closes and a new store opens the same file
- **THEN** the game and the session log load unchanged
- **AND** `PRAGMA journal_mode` still reports `wal`
- **AND** `PRAGMA synchronous` still reports `1`

#### Scenario: A file that cannot use WAL fails startup

- **GIVEN** a data file whose filesystem rejects write-ahead logging
- **WHEN** `createSqliteStorage` opens that file
- **THEN** it throws a `StorageError`
- **AND** the message names the data file
- **AND** the message names the returned journal mode

#### Scenario: A corrupt file keeps its current error

- **GIVEN** a file that is not a readable SQLite database
- **WHEN** `createSqliteStorage` opens that file
- **THEN** it throws a `StorageError`
- **AND** the message names the data file
- **AND** the store sets no journal mode on that file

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

### Requirement: A stored achievement date is a UTC date string

The SQLite store SHALL write `high_scores.achieved_at` as the UTC date string of
the row, and it SHALL keep the column type. The read of one high-score row SHALL
accept only a value that holds the form `YYYY-MM-DDTHH:mm:ss.sssZ`. The read
SHALL pass the value through `isUtcDate` before it returns the row. A value in
another form SHALL fail the load with a `StorageError` whose message names the
session id. The in-memory store SHALL reject the same value, so both
implementations accept one form.

#### Scenario: The reader accepts the UTC form

- **GIVEN** a stored row whose `achieved_at` is `2026-11-29T10:00:00.000Z`
- **WHEN** the repository loads the row
- **THEN** it returns the row with `achievedAt` equal to that string

#### Scenario: The reader rejects a local form

- **GIVEN** a stored row whose `achieved_at` is `2026-11-29T10:00:00`
- **WHEN** the repository loads the row
- **THEN** it throws a `StorageError`
- **AND** the message names the session id

#### Scenario: The reader rejects an offset form

- **GIVEN** a stored row whose `achieved_at` is
  `2026-11-29T14:00:00.000+04:00`
- **WHEN** the repository loads the row
- **THEN** it throws a `StorageError`
- **AND** the message names the session id

#### Scenario: An earlier row keeps its bytes

- **GIVEN** a data file that this build wrote
- **WHEN** a new store opens the file
- **THEN** every `achieved_at` value keeps its bytes
- **AND** the load reports no error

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

### Requirement: User settings have their own table and repository
The SQLite store SHALL create one `user_settings` table with `user_id` as its primary key, `settings` as a `TEXT NOT NULL DEFAULT '{}'` column, and `updated` as a nullable `TEXT` column. It SHALL keep at most one row per user. A settings write SHALL replace `settings` and `updated` in that one row through an upsert, and it SHALL NOT write the `users` row. The store SHALL define `UserSettingsRepository` with `findByUserId(userId)` and `save(userId, snapshot)`. A snapshot SHALL carry the `settings` document and a `string | null` `updated` value. `findByUserId` SHALL answer the stored snapshot, or `undefined` when the user has no row. `save` SHALL write the JSON text of the validated document and the `updated` value. The SQLite read SHALL parse the document and SHALL fail with a `StorageError` when it is not a JSON object. It SHALL fail with a `StorageError` when `updated` is neither `null` nor a UTC date string. The in-memory implementation SHALL keep the same snapshot in one map entry and SHALL answer the same values.

#### Scenario: An absent row reads as undefined

- **GIVEN** a store with no `user_settings` row
- **WHEN** the repository reads the document of a user
- **THEN** it answers `undefined`
- **AND** it creates no row

#### Scenario: One snapshot round-trips through SQLite

- **GIVEN** a snapshot with all four settings and a UTC `updated` value
- **WHEN** the repository saves it and a new store opens the same file
- **THEN** the read answers the same document and the same `updated` value

#### Scenario: A save replaces the one row

- **GIVEN** a user with a stored snapshot
- **WHEN** the repository saves a second snapshot for that user
- **THEN** the table holds one row for that user
- **AND** its `settings` value is the second document
- **AND** its `updated` value is the second update time

#### Scenario: The settings write leaves the user row unchanged

- **GIVEN** a user with a name, a type, an engine binding, and a password hash
- **WHEN** the repository saves a settings snapshot
- **THEN** every user column keeps its value

#### Scenario: A value outside a JSON object fails the read

- **GIVEN** a `user_settings` row whose `settings` value is `[]`
- **WHEN** the repository reads that row
- **THEN** it throws a `StorageError`

#### Scenario: A value outside the UTC form fails the read

- **GIVEN** a `user_settings` row whose `updated` value is
  `2026-12-08T10:00:00`
- **WHEN** the repository reads that row
- **THEN** it throws a `StorageError`

#### Scenario: A null update time is accepted

- **GIVEN** a `user_settings` row whose `updated` value is `null`
- **WHEN** the repository reads that row
- **THEN** the snapshot carries the stored document
- **AND** its `updated` value is `null`

#### Scenario: The in-memory store answers the same snapshot

- **GIVEN** an in-memory store
- **WHEN** the repository saves a snapshot and reads it again
- **THEN** the read answers the same document and `updated` value
- **AND** an absent user reads as undefined

