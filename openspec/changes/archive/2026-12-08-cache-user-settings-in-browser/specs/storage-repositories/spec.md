## MODIFIED Requirements

### Requirement: A new schema version resets game, session, and high-score rows
The SQLite store SHALL create the current tables and SHALL write `PRAGMA user_version = 5` on every open. It SHALL NOT repair the shape of an existing table. `scripts/migrate-db.mjs` SHALL add a missing `user_settings.updated` column, SHALL keep every settings row, and SHALL drop no table. An open of a version `5` file SHALL keep every row. An open of a new file SHALL drop nothing.

#### Scenario: A version 4 file gains the update column

- **GIVEN** a version `4` file with one user and one settings document
- **WHEN** the migration script runs on that file and `createSqliteStorage` opens
  it
- **THEN** the user and the settings document load unchanged
- **AND** the document reports `updated` `null`
- **AND** `PRAGMA user_version` reports `5`

#### Scenario: A repeated open keeps the version 5 rows

- **GIVEN** a version `5` file with one user, one game, and one settings document
- **WHEN** `createSqliteStorage` opens the file again
- **THEN** the user, game, and settings rows load unchanged
- **AND** the store drops no table

#### Scenario: A new file starts empty at version 5

- **GIVEN** a data file path that does not exist yet
- **WHEN** `createSqliteStorage` opens that path
- **THEN** every collection loads empty
- **AND** `PRAGMA user_version` reports `5`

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
