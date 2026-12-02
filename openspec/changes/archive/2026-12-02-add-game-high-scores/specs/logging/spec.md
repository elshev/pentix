## MODIFIED Requirements

### Requirement: The server records its lifecycle and its background work

`PentixGameLifecycle.load()` SHALL write one `info` record after the load. That record SHALL carry `userCount`, `gameCount`, and `sessionCount`.

`PentixGameLifecycle.createUser`, `createGame`, and `createSession` SHALL write one `info` record after the store write succeeds. The record SHALL name the created id.

A session that reaches `game-over` SHALL write one `info` record with `sessionId`, `userId`, and `score`.

`DemoRunService` SHALL write one `info` record when a run starts, with `runId` and `gameCount`. It SHALL write one `info` record when a run completes, with `runId` and `completedGameCount`. It SHALL write one `error` record when a run fails, with `runId` and the error value.

`HighScoreService.submit()` SHALL write one `error` record with `sessionId` when the repository write rejects, and it SHALL rethrow that rejection.

`createSqliteStorage` SHALL write one `info` record when it opens the data file. That record SHALL carry `dataFile` and `schemaVersion`.

#### Scenario: Startup reports its working set

- **GIVEN** a store with two users, three games, and four session logs
- **WHEN** the lifecycle loads
- **THEN** one record carries `userCount` `2`, `gameCount` `3`, and `sessionCount` `4`

#### Scenario: A finished session writes one record

- **GIVEN** a server with a memory logger
- **WHEN** an import or a next-piece request ends one session
- **THEN** one record carries the session id, the user id, and the final score

#### Scenario: A failed demo run writes one error record

- **GIVEN** a demo store that rejects one session write
- **WHEN** a run plays that session
- **THEN** the run snapshot reports `failed`
- **AND** one record carries level `error` and the run id
