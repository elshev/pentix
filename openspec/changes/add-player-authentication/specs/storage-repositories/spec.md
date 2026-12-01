## MODIFIED Requirements

### Requirement: Engine-agnostic repository interfaces for each entity

The server SHALL define repository interfaces for users, password credentials,
authentication sessions, games, sessions, and high scores. Those interfaces
expose create, read, and save operations, where needed, without referencing any
specific storage engine. Application code SHALL depend only on these interfaces.

A credential interface SHALL read the stored hash of one user and write that
value. An authentication session interface SHALL insert one row, find one row by
its token hash, delete one row, and delete every expired row. Neither interface
SHALL expose a storage engine type to its caller.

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

### Requirement: A new schema version resets game, session, and high-score rows

`createSqliteStorage` SHALL read `PRAGMA user_version` before it creates the
schema. A version below `2` SHALL drop `games`, `game_sessions`, and
`high_scores` before it creates the current tables. A version below `2` SHALL keep
its `users` rows. The migration to version `3` SHALL add the `password_hash`
column and the `auth_tokens` table, and it SHALL drop no table. The store SHALL
write version `3` after the migration. A file that already reports version `3`
SHALL keep every row. A new file SHALL drop nothing.

#### Scenario: An older file keeps its users and loses game rows

- **GIVEN** a version `1` file with one user, one game, one session, and one
  high-score row
- **WHEN** `createSqliteStorage` opens the file
- **THEN** the user row survives
- **AND** the game, session, and high-score collections load empty
- **AND** `PRAGMA user_version` reports `3`

#### Scenario: A repeated open keeps the version 3 rows

- **GIVEN** a version `3` file with one user and one game
- **WHEN** `createSqliteStorage` opens the file again
- **THEN** the user and game rows load unchanged
- **AND** the store drops no table

#### Scenario: A version 2 file gains the authentication rows

- **GIVEN** a version `2` file with one user, one game, one session, and one
  high-score row
- **WHEN** `createSqliteStorage` opens the file
- **THEN** every row loads unchanged
- **AND** `users` holds a `password_hash` column
- **AND** the `auth_tokens` table exists and holds no row
- **AND** `PRAGMA user_version` reports `3`

#### Scenario: A new file starts empty at version 3

- **GIVEN** a data file path that does not exist yet
- **WHEN** `createSqliteStorage` opens that path
- **THEN** every collection loads empty
- **AND** `PRAGMA user_version` reports `3`

## ADDED Requirements

### Requirement: The credential and the token are durable


The SQLite store SHALL write the password hash of a user to `users.password_hash`
and SHALL keep that column nullable. The store SHALL write one `auth_tokens` row
for each issued token, with `id` as the hex SHA-256 of the token, and with
`user_id`, `created_at`, and `expires_at` as their own columns. The row SHALL
hold no plaintext token.

Both implementations SHALL round-trip a credential and a token row, so a
reopened store answers the same login and the same authenticated request. The
in-memory store SHALL provide the same operations for tests.

#### Scenario: A credential survives a reopen

- **GIVEN** a registered user in a SQLite store
- **WHEN** the store closes and a new store opens the same file
- **AND** a test reads the stored hash of that user
- **THEN** the value equals the first stored hash
- **AND** a login with the right password succeeds

#### Scenario: A token survives a reopen

- **GIVEN** an issued token in a SQLite store
- **WHEN** the store closes and a new store opens the same file
- **THEN** one row holds the hex SHA-256 of the token
- **AND** the `user_id` of the row equals the user id
- **AND** `GET /v1/auth/session` with that token answers `200`

#### Scenario: The store keeps no plaintext token

- **GIVEN** an issued token
- **WHEN** a test reads every `auth_tokens` column
- **THEN** no value equals the token
- **AND** one `id` value equals its hex SHA-256

#### Scenario: A user without a credential stores a null value

- **GIVEN** an AI user and a user created by `POST /v1/users`
- **WHEN** a test saves each to SQLite storage
- **THEN** each `password_hash` value is null
- **AND** each user row loads unchanged

### Requirement: The server deletes an expired token row at startup

The server SHALL delete every `auth_tokens` row whose `expires_at` is at or
before the clock value when it starts. `AuthTokenRepository.deleteExpired` SHALL
perform the delete, and the delete SHALL change no other table. A store that a
test opens without a server keeps its rows until a server starts on that store.

#### Scenario: The server deletes an expired token row at startup

- **GIVEN** a version `3` file whose `auth_tokens` row carries an `expires_at`
  before the clock value
- **WHEN** the server starts on that file
- **THEN** the table holds no row for that token
- **AND** every other row stays

