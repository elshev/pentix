# logging Specification

## Purpose

Define the one `ILogger` contract that the server and the browser client share. Define the Pino server logger and its stamped files, the request and lifecycle records of `PentixServer`, and the correlation id that every record carries.
## Requirements
### Requirement: One logger contract serves the server and the browser client

`packages/pentix-core/src/logging.ts` SHALL define `LogLevel` as one of `debug`, `info`, `warn`, and `error`. It SHALL define `LogContext` as a read-only record of `unknown` values. It SHALL define `ILogger` with one method per level.

`debug`, `info`, and `warn` SHALL accept `(message: string, context?: LogContext)`. `error` SHALL accept `(message: string, error?: unknown, context?: LogContext)`. Every method SHALL return `void`. The module SHALL export `ILogger`, `LogLevel`, and `LogContext` through `packages/pentix-core/src/index.ts`.

An `ILogger` implementation SHALL NOT throw from a log call. A sink failure SHALL NOT change the result of the caller.

`createNoopLogger()` SHALL return an `ILogger` that writes nothing. `createMemoryLogger()` SHALL return an `ILogger` and keep every record in call order. Each kept record SHALL carry its level, its message, its optional error, and its optional context.

#### Scenario: The noop logger writes nothing

- **GIVEN** a `createNoopLogger()` value
- **WHEN** a caller writes one record at each level
- **THEN** the calls return without a value
- **AND** no output and no file appears

#### Scenario: The memory logger keeps the call order

- **GIVEN** a `createMemoryLogger()` value
- **WHEN** a caller writes `debug`, `info`, `warn`, and `error` in that order
- **THEN** the four records stay in that order
- **AND** each record carries the level of its call
- **AND** the error record carries the supplied error and context

#### Scenario: A caller passes any caught value as the error

- **GIVEN** a `catch` block whose binding is `unknown`
- **WHEN** the block calls `logger.error('Operation failed', error, { userId })`
- **THEN** the call compiles without a cast
- **AND** the record keeps the value and the context

### Requirement: The server logger writes one JSON line to standard output and to the server log file

`apps/pentix-server/src/logging.ts` SHALL expose `createPinoLogger(options)` and return an `ILogger`. The options SHALL carry `service`, `logDirectory`, `fileName`, `level`, `writeToStdout`, `clock`, `maxFileBytes`, and `maxFileCount`.

The factory SHALL create `logDirectory` when it does not exist. It SHALL open a new file in that directory for each call. The file name SHALL be `<stamp>-<fileName>`, where `<stamp>` is the option clock value in the `utc` zone as `yyyyMMdd-HHmmss`. A name that already exists SHALL gain a counter before the extension, for example `20261130-100000-server-2.log`.

The factory SHALL write each line to the current file, and it SHALL also write each line to standard output when `writeToStdout` is `true`.

Each line SHALL be one JSON object. It SHALL carry `level` as one `LogLevel` string, `time` as a UTC date string, and `service` as the option value. It SHALL carry `message` as the call message and `context` as the call context when the caller passes one. An `Error` value SHALL reach the line as `err` with `type`, `message`, and `stack`. A non-`Error` value SHALL reach the line as `err` with `type` and a stable text form.

A record below the configured `level` SHALL write no line. A sink failure SHALL write one `console.warn` and SHALL return without a throw.

#### Scenario: One record writes one line to the file

- **GIVEN** a logger for a temporary log directory with `fileName` `server.log` and a fixed clock
- **WHEN** a caller writes `logger.info('HTTP request', { statusCode: 200 })`
- **THEN** one file holds one line
- **AND** its name is `20261130-100000-server.log`
- **AND** the line parses as one JSON object
- **AND** its `level` is `info`, its `service` is the option value, and its `message` is `HTTP request`
- **AND** its `context` holds `statusCode` with the value `200`
- **AND** its `time` matches `UTC_DATE_PATTERN`

#### Scenario: Every logger call opens a new file

- **GIVEN** one temporary log directory and a fixed clock
- **WHEN** a caller builds two loggers with `fileName` `server.log` and writes one record through each
- **THEN** the directory holds `20261130-100000-server.log` and `20261130-100000-server-2.log`
- **AND** each file holds one line

#### Scenario: An error keeps its stack

- **GIVEN** a server logger
- **WHEN** a caller writes `logger.error('Request failed', new Error('boom'))`
- **THEN** the line carries `err.type` `Error`, `err.message` `boom`, and a non-empty `err.stack`

#### Scenario: The level filters a record

- **GIVEN** a server logger with level `info`
- **WHEN** a caller writes one `debug` record and one `info` record
- **THEN** the file holds one line
- **AND** that line carries the `info` message

#### Scenario: The factory creates a missing folder

- **GIVEN** a log directory path with no folder at that path
- **WHEN** a caller builds the logger and writes one record
- **THEN** the folder exists
- **AND** the file inside it holds the record

### Requirement: A log file rotates at a size cap and retires the oldest file

`apps/pentix-server/src/logging.ts` SHALL expose `createRotatingFileSink(options)` with `write(line)` and `close()`. The factory SHALL write through that sink.

The sink options SHALL carry `maxFileBytes` and `maxFileCount`. Their defaults SHALL be `10485760` bytes and `14` files.

Before it writes a line, the sink SHALL compare the current file size plus the line size with `maxFileBytes`. A line that would pass the cap SHALL start a new file with a new stamp from the clock.

On open and after each rotation, the sink SHALL list the directory and keep the files of its own `fileName`. When the file count passes `maxFileCount`, it SHALL delete the oldest names first. The sink SHALL leave every file of the other `fileName` in place.

#### Scenario: A full file starts a new one

- **GIVEN** a logger with `maxFileBytes` `200` and a fixed clock
- **WHEN** a caller writes enough records to pass `200` bytes
- **THEN** the directory holds more than one `*-server.log` file
- **AND** every file name matches `^\d{8}-\d{6}-server(-\d+)?\.log$`
- **AND** every written record appears once across the files

#### Scenario: The count cap deletes the oldest file

- **GIVEN** a directory with three `-server.log` files of older stamps
- **WHEN** a caller builds a logger with `maxFileCount` `2`
- **THEN** two `-server.log` files remain
- **AND** the oldest name is gone

#### Scenario: Retention leaves the other file kind alone

- **GIVEN** a directory with one `-client.log` file and two `-server.log` files
- **WHEN** a caller builds a server logger with `maxFileCount` `1`
- **THEN** the `-client.log` file remains
- **AND** one `-server.log` file remains

### Requirement: Each HTTP request writes one record

`createPentixApp` SHALL register one middleware before its routes. The middleware SHALL measure the elapsed time of one request and SHALL write one record after the response exists. The record SHALL carry the message `HTTP request` and the context fields `method`, `path`, `statusCode`, `durationMs`, and `correlationId`.

The level SHALL be `error` for a status code of `500` and above, `warn` for a status code of `400` to `499`, and `info` otherwise.

`createPentixApp` SHALL write one `error` record for an unhandled error, with the error value and the context fields `method`, `path`, and `correlationId`. The response SHALL keep its `500` status and its `{ message }` body.

The `correlationId` value SHALL equal the `X-Correlation-ID` response header of that request.

#### Scenario: A successful request writes one info record

- **GIVEN** a server with a memory logger
- **WHEN** a client creates a user
- **THEN** one record carries the message `HTTP request` at level `info`
- **AND** its `method` is `POST`, its `path` is `/v1/users`, and its `statusCode` is `201`
- **AND** its `durationMs` is a non-negative number
- **AND** its `correlationId` is a non-empty string

#### Scenario: A rejected request writes one warn record

- **GIVEN** a server with a memory logger
- **WHEN** a client requests a user id that is not a UUIDv7 value
- **THEN** one request record carries level `warn`
- **AND** its `statusCode` is `400`
- **AND** its `correlationId` equals the response header value

#### Scenario: An unhandled error writes one error record

- **GIVEN** a server with a memory logger and a store that rejects one call
- **WHEN** a client sends the request that reaches that call
- **THEN** the response status is `500` with a `{ message }` body
- **AND** one record carries level `error`, the error value, the request method and path, and the request correlation id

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

### Requirement: The server process writes its two files under the log directory

`apps/pentix-server/src/main.ts` SHALL read `logDirectory` from `loadPentixServerSettings()`. It SHALL build the server logger with `fileName` `server.log` and the client sink with `fileName` `client.log`, both in that directory. Both loggers SHALL write to standard output.

The server logger SHALL cover every startup fact that the earlier startup report printed. That set is the listening URL, the API reference path, and the OpenAPI document path. It also holds the settings file, the data file, the backup directory, and the log directory. A settings failure SHALL write its message to standard error and SHALL exit with code `1`. The process does not know the log directory before it reads the settings.

#### Scenario: The shipped settings name the log folder

- **GIVEN** the shipped settings file and no environment override
- **WHEN** the server starts
- **THEN** one `20261130-100000-server.log` file and one `20261130-100000-client.log` file appear under the repository `logs` folder
- **AND** the startup records also appear on standard output

#### Scenario: Two starts create four files

- **GIVEN** a server that starts twice in one minute
- **WHEN** each start writes one startup record
- **THEN** the log directory holds two stamped server files
- **AND** it holds two stamped client files
- **AND** the second start does not append to the first file

#### Scenario: The environment moves the log folder

- **GIVEN** a process that sets `PENTIX_LOG_DIRECTORY` to a temporary folder
- **WHEN** the server starts
- **THEN** a stamped `-server.log` file and a stamped `-client.log` file appear in that folder
- **AND** the repository `logs` folder receives no new file

