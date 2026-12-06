## MODIFIED Requirements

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

### Requirement: A new schema version resets game, session, and high-score rows

`createSqliteStorage` SHALL read `PRAGMA user_version` before it creates the
schema. A version below `2` SHALL drop `games`, `game_sessions`, and
`high_scores` before it creates the current tables. A version below `2` SHALL keep
its `users` rows. The migration to version `3` SHALL add the `password_hash`
column and the `auth_tokens` table, and it SHALL drop no table. The migration to
version `4` SHALL create the `user_settings` table, and it SHALL drop no table.
The store SHALL write version `4` after the migration. A file that already
reports version `4` SHALL keep every row. A new file SHALL drop nothing.

#### Scenario: An older file keeps its users and loses game rows

- **GIVEN** a version `1` file with one user, one game, one session, and one
  high-score row
- **WHEN** `createSqliteStorage` opens the file
- **THEN** the user row survives
- **AND** the game, session, and high-score collections load empty
- **AND** `PRAGMA user_version` reports `4`

#### Scenario: A repeated open keeps the version 4 rows

- **GIVEN** a version `4` file with one user, one game, and one settings document
- **WHEN** `createSqliteStorage` opens the file again
- **THEN** the user, game, and settings rows load unchanged
- **AND** the store drops no table

#### Scenario: A version 2 file gains the authentication and settings rows

- **GIVEN** a version `2` file with one user, one game, one session, and one
  high-score row
- **WHEN** `createSqliteStorage` opens the file
- **THEN** every row loads unchanged
- **AND** `users` holds a `password_hash` column
- **AND** the `auth_tokens` table exists and holds no row
- **AND** the `user_settings` table exists and holds no row
- **AND** `PRAGMA user_version` reports `4`

#### Scenario: A version 3 file gains the settings table

- **GIVEN** a version `3` file with one user, one game, one session, and one
  authentication token
- **WHEN** `createSqliteStorage` opens the file
- **THEN** every row loads unchanged
- **AND** the `user_settings` table exists and holds no row
- **AND** `PRAGMA user_version` reports `4`

#### Scenario: A new file starts empty at version 4

- **GIVEN** a data file path that does not exist yet
- **WHEN** `createSqliteStorage` opens that path
- **THEN** every collection loads empty
- **AND** `PRAGMA user_version` reports `4`

## ADDED Requirements

### Requirement: User settings have their own table and repository

The SQLite store SHALL create one `user_settings` table with `user_id` as its
primary key and `settings` as a `TEXT NOT NULL DEFAULT '{}'` column. It SHALL keep
at most one row per user. A settings write SHALL replace that one row through an
upsert, and it SHALL NOT write the `users` row.

The store SHALL define `UserSettingsRepository` with `findByUserId(userId)` and
`save(userId, settings)`. `findByUserId` SHALL answer the stored document, or
`undefined` when the user has no row. `save` SHALL write the JSON text of the
validated document. The SQLite read SHALL parse the value and SHALL fail with a
`StorageError` when the value is not a JSON object. The in-memory implementation
SHALL keep the same document in one map entry and SHALL answer the same values.

#### Scenario: An absent row reads as undefined

- **GIVEN** a store with no `user_settings` row
- **WHEN** the repository reads the document of a user
- **THEN** it answers `undefined`
- **AND** it creates no row

#### Scenario: One document round-trips through SQLite

- **GIVEN** a document with all four settings
- **WHEN** the repository saves it and a new store opens the same file
- **THEN** the read answers the same document

#### Scenario: A save replaces the one row

- **GIVEN** a user with a stored document
- **WHEN** the repository saves a second document for that user
- **THEN** the table holds one row for that user
- **AND** its `settings` value is the second document

#### Scenario: The settings write leaves the user row unchanged

- **GIVEN** a user with a name, a type, an engine binding, and a password hash
- **WHEN** the repository saves a settings document
- **THEN** every user column keeps its value

#### Scenario: A value outside a JSON object fails the read

- **GIVEN** a `user_settings` row whose `settings` value is `[]`
- **WHEN** the repository reads that row
- **THEN** it throws a `StorageError`

#### Scenario: The in-memory store answers the same document

- **GIVEN** an in-memory store
- **WHEN** the repository saves a document and reads it again
- **THEN** the read answers the same document
- **AND** an absent user reads as undefined
