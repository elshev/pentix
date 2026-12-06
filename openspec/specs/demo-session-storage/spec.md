# demo-session-storage Specification

## Purpose
TBD - created by archiving change save-demo-game-sessions. Update Purpose after archive.
## Requirements
### Requirement: Every registered demo engine owns one AI user

`PentixServer` SHALL retain exactly one `User` row for every demo engine in its
configured engine list. The row SHALL carry `type` `ai` and `engineId` set to the
engine id. Its `name` SHALL be the engine name. Its `id` SHALL be a UUIDv7 value
from the server id seam. The server SHALL create a missing row during startup,
after it loads the retained users, through `UserRepository.create`. When a
retained row already has that `engineId`, the server SHALL reuse the row and
SHALL NOT create another. A removed engine SHALL keep its row and SHALL NOT block
startup. A request to `POST /v1/users` SHALL NOT create an AI user, and a `type`
in that request body SHALL NOT set the stored type.

#### Scenario: The first start seeds one user per engine

- **GIVEN** a durable store with no AI user and the built-in registry with nine engines
- **WHEN** `PentixServer` starts
- **THEN** the store holds nine user rows with `type` `ai`
- **AND** their `engineId` values equal the nine registered engine ids
- **AND** every `id` is a UUIDv7 value

#### Scenario: A restart reuses the seeded rows

- **GIVEN** a retained AI user for `delphi5` and a server that stopped
- **WHEN** the server starts again on the same store
- **THEN** `GET /v1/users` holds exactly one row with `engineId` `delphi5`
- **AND** that row keeps its original `id` and `name`

#### Scenario: The engine list decides the seeded set

- **GIVEN** a server context whose engine list holds one stub engine
- **WHEN** the server starts
- **THEN** the store holds one AI user row
- **AND** its `engineId` equals the stub engine id

#### Scenario: A client cannot create an AI user

- **GIVEN** a request body of `{ "name": "Ada", "type": "ai" }`
- **WHEN** a client posts to `/v1/users`
- **THEN** the response status is `201`
- **AND** the created user reports `type` `human`
- **AND** the user has no `engineId`

### Requirement: Demo session storage uses the configured data path

The server SHALL take its data file from the app settings file that `server-settings` owns. `apps/pentix-server/src/main.ts` SHALL pass the resolved `dataFile` to the SQLite store, and `PENTIX_DATA_FILE` SHALL override the `dataFile` value of that file. The shipped settings file SHALL name `C:\db\pentix\pentix.db`. Demo game and session rows SHALL reach the repositories that this setting configures. The change SHALL add no second database file and no demo-specific setting. When the server runs with in-memory storage, a demo run SHALL still complete and SHALL keep no row after a restart.

#### Scenario: The configured data file holds the demo rows

- **GIVEN** a server started from `main.ts` with the shipped settings file and no environment override
- **WHEN** a demo run completes
- **THEN** `C:\db\pentix\pentix.db` holds the run's game and session rows
- **AND** the store creates no other file

#### Scenario: No demo-specific setting exists

- **GIVEN** the documented server settings
- **WHEN** an operator looks for the demo storage path
- **THEN** the `dataFile` key of the app settings file names it
- **AND** no demo-specific variable appears

#### Scenario: The environment override moves the demo rows

- **GIVEN** a running server whose process sets `PENTIX_DATA_FILE` to `D:\data\pentix.db`
- **WHEN** a demo run completes
- **THEN** `D:\data\pentix.db` holds the run's game and session rows
- **AND** `C:\db\pentix\pentix.db` is not written

#### Scenario: In-memory storage keeps the run working

- **GIVEN** a server started with in-memory storage
- **WHEN** a demo run completes
- **THEN** the snapshot reports its engine lines and its game entries
- **AND** a restarted server holds no demo row

### Requirement: A finished demo session is stored with its statistics

`DemoRunService` SHALL store one `PentixGame` for every game of a run. It SHALL
store one AI session result for every engine's session when that session reaches
`game-over`. The game SHALL be written before a session result that references
it. The result SHALL carry the session id, the engine's AI user id as `userId`,
the game id, the opening level as `level`, the seed column as `seedColumn`, the
status `game-over`, and the full `GameSessionStatistics` that playback reached.
It SHALL NOT store an action log, an action string, or a full board snapshot.

The service SHALL write each result once, after that session ends. It SHALL
submit one high-score row for that session after the result write. It SHALL NOT
write a result or a high-score row for a session that has not ended. A result
write failure SHALL fail the run, SHALL publish no standings, and SHALL keep the
rows that earlier finished sessions wrote. A high-score submission failure SHALL
fail the run in the same way and SHALL keep the session result that it already
wrote.

#### Scenario: One game seeds one result per engine

- **GIVEN** two stub engines and a run of `1` game
- **WHEN** the run completes
- **THEN** the store holds one new game row
- **AND** it holds two new AI session results
- **AND** each result reports its engine's AI user as `userId`

#### Scenario: A result is written once, when the session ends

- **GIVEN** a run with a stub engine that plays to `game-over`
- **WHEN** the run completes
- **THEN** each session id appears in the store exactly once
- **AND** no session row existed while the run was queued

#### Scenario: The result carries statistics and no actions

- **GIVEN** a stored AI demo session result
- **WHEN** its row is inspected
- **THEN** it holds the score, level, cleared lines, blocks, action counts, and
  piece counts of the finished session
- **AND** its action field is empty
- **AND** it holds no per-piece action string

#### Scenario: Every finished demo session reaches the AI table

- **GIVEN** a run of `1` game over two stub engines
- **WHEN** the run completes
- **THEN** the high-score table holds one `ai` row per finished session
- **AND** each row carries that session's `statistics.score`

#### Scenario: A storage failure fails the run

- **GIVEN** a session repository whose result write rejects
- **WHEN** a run reaches its first finished session
- **THEN** the run reports `failed`
- **AND** the snapshot carries the storage error message

#### Scenario: A high-score failure fails the run

- **GIVEN** a high-score repository whose `submit` rejects
- **WHEN** a run reaches its first finished session
- **THEN** the run reports `failed`
- **AND** the snapshot carries the storage error message
- **AND** the session result for that session is still stored

### Requirement: A durable AI session row keeps its statistics and opening fields

`DemoRunService` SHALL pass each finished demo session to the repository as one
AI session result. The SQLite implementation SHALL store that result as its
`level`, `seedColumn`, `status`, and one `statistics` field. The `statistics`
field SHALL hold the JSON form of `GameSessionStatistics`. The `actions` field
SHALL be empty. The row SHALL hold no piece id and no action code. The session
loader SHALL join the game row and SHALL return the statistics without replaying
an action log. The rebuilt result SHALL equal the session that live playback
reached in `status`, `statistics`, `id`, `userId`, and `gameId`.

#### Scenario: A stored AI row holds no action code

- **GIVEN** a finished demo session whose statistics hold score `1200`
- **WHEN** the SQLite session repository saves it
- **THEN** its `actions` field is empty
- **AND** its row holds the opening `level` and `seedColumn`
- **AND** its `statistics` field decodes to the session statistics

#### Scenario: A reload restores the statistics without a replay

- **GIVEN** a stored AI row whose `statistics` field holds a finished result
- **WHEN** the session repository loads that row
- **THEN** it returns the result with the stored statistics and status
- **AND** it returns no action log
- **AND** no action string is applied

#### Scenario: A human row keeps its action log

- **GIVEN** a stored human session row whose `actions` field holds `LTT|RC`
- **WHEN** the session repository loads that row
- **THEN** it returns the human action log unchanged
- **AND** its `statistics` and `status` fields stay null

#### Scenario: A missing game row fails the load

- **GIVEN** a session row whose `game_id` has no game row
- **WHEN** the session repository loads
- **THEN** it throws a `StorageError` that names the session

