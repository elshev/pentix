# client-logging Specification

## Purpose
TBD - created by archiving change add-structured-logging. Update Purpose after archive.
## Requirements
### Requirement: The browser client implements ILogger over the console and a buffer

`apps/pentix-web/src/logging/logger.ts` SHALL export `createBrowserLogger(options)` and return a `BrowserLogger`. `BrowserLogger` SHALL extend `ILogger` with `flush(): Promise<void>`.

A call at or above the configured level SHALL write one line with the matching console method (`console.debug`, `console.info`, `console.warn`, or `console.error`). The call SHALL also append one `LogRecord` to the buffer. A call below the level SHALL write nothing.

`LogRecord` SHALL carry `time` as a UTC date string, `level`, `message`, and the optional `context` and `error`. The error part SHALL carry `name`, `message`, and the optional `stack`.

The buffer SHALL hold at most `maxRecordCount` records. A record beyond that count SHALL drop the oldest record first.

The logger SHALL NOT throw. A flush that fails SHALL drop the batch and SHALL write one `console.warn` for the whole logger instance.

#### Scenario: A call writes the console line and the record

- **GIVEN** a browser logger with a stub console and level `debug`
- **WHEN** a caller writes `info('Game started', { level: 9 })`
- **THEN** the stub console receives one `info` line
- **AND** the buffer holds one record with the `info` level and the supplied context
- **AND** its `time` matches `UTC_DATE_PATTERN`

#### Scenario: A record below the level writes nothing

- **GIVEN** a browser logger with level `warn`
- **WHEN** a caller writes one `debug` record and one `warn` record
- **THEN** the stub console receives one line
- **AND** the buffer holds one record

#### Scenario: The buffer drops the oldest record

- **GIVEN** a browser logger with `maxRecordCount` `2`
- **WHEN** a caller writes three records
- **THEN** the buffer holds the second and the third record

#### Scenario: A failed flush keeps the page running

- **GIVEN** a browser logger whose `send` function rejects
- **WHEN** a caller flushes
- **THEN** `flush()` resolves
- **AND** the stub console receives one warning
- **AND** the buffer holds no record

### Requirement: The browser client delivers records in one batch request

The browser logger SHALL flush when the buffer reaches `batchSize` records or when `flushIntervalMs` elapses, whichever comes first.

A flush SHALL send `POST` to the client log endpoint with the header `content-type: application/json`, the body `{ records }`, and `keepalive` set to `true`. It SHALL clear the buffer after a `202` response. It SHALL drop the batch after any other response or any network failure.

The endpoint SHALL be `${origin}/v1/client-logs`, where `origin` comes from `VITE_PENTIX_SERVER_ORIGIN`. An empty value SHALL mean the page origin. `apps/pentix-web/src/logging/endpoint.ts` SHALL hold that rule.

The client SHALL flush once more on `pagehide`.

#### Scenario: The batch size triggers one request

- **GIVEN** a browser logger with `batchSize` `2` and a stub `send` function
- **WHEN** a caller writes two records
- **THEN** one request carries both records
- **AND** the buffer holds no record

#### Scenario: The endpoint follows the configured origin

- **GIVEN** a build with `VITE_PENTIX_SERVER_ORIGIN` set to `http://127.0.0.1:3100`
- **WHEN** a caller reads the client log endpoint
- **THEN** the endpoint is `http://127.0.0.1:3100/v1/client-logs`

#### Scenario: An empty origin keeps the page origin

- **GIVEN** a build with no `VITE_PENTIX_SERVER_ORIGIN` value
- **WHEN** a caller reads the client log endpoint
- **THEN** the endpoint starts with `/v1/client-logs`

### Requirement: The server accepts one validated client log batch

`PentixServer` SHALL serve `POST /v1/client-logs` with tag `Logs`. The body SHALL hold `records` with at least one and at most `100` entries.

Each entry SHALL carry `time` as a UTC date string, `level` as one `LogLevel` value, and `message` with `1` to `2000` characters. It SHALL carry an optional `context` with at most `20` keys and `1000` characters per value. It SHALL carry an optional `error` with `name` and `message` of at most `1000` characters each and an optional `stack` of at most `8000` characters.

A valid batch SHALL answer `202` with `{ acceptedRecordCount }`. The count SHALL equal the number of records in the batch. The route SHALL pass the records to `ClientLogService` before it answers.

An invalid batch SHALL answer `400` with the server's `{ message }` envelope. An invalid batch SHALL write no log record.

#### Scenario: A valid batch answers 202

- **GIVEN** a running server
- **WHEN** a client posts one record at level `info`
- **THEN** the status is `202`
- **AND** the body carries `acceptedRecordCount` `1`

#### Scenario: A batch over the record cap answers 400

- **GIVEN** a running server
- **WHEN** a client posts `101` records
- **THEN** the status is `400`
- **AND** the client log file holds no record from that request

#### Scenario: An unknown level answers 400

- **GIVEN** a running server
- **WHEN** a client posts one record at level `trace`
- **THEN** the status is `400`
- **AND** the body carries a `message`

### Requirement: The server sink writes each client record to the client log file

`apps/pentix-server/src/client-logs.ts` SHALL expose `ClientLogService`. It SHALL receive an `ILogger` as its client sink.

`write(records)` SHALL write one sink record per input record at the input level. Each sink record SHALL carry the input `message`, the input context plus `source` `client` and `clientTime` set to the input `time`, and the input error as the error value.

`write` SHALL return the written `acceptedRecordCount`. A sink failure SHALL NOT change the `202` answer.

#### Scenario: One batch writes one line per record

- **GIVEN** a server whose client sink writes to a temporary log directory
- **WHEN** a client posts two records
- **THEN** one `*-client.log` file in that directory holds two lines
- **AND** each line carries `source` `client` and its `clientTime`
- **AND** the response body carries `acceptedRecordCount` `2`

#### Scenario: A server without a client sink stays silent

- **GIVEN** a `createPentixServer` call with no `clientLogger`
- **WHEN** a client posts one valid batch
- **THEN** the status is `202`
- **AND** no log file appears

### Requirement: The browser logs its start and its uncaught errors

`apps/pentix-web/src/main.tsx` SHALL create one browser logger and write one `info` record at start.

It SHALL register one `error` listener and one `unhandledrejection` listener on the browser global object. Each listener SHALL write one `error` record with the message and the error value.

A failed delivery SHALL NOT stop the page from rendering or from playing.

#### Scenario: The page start writes one record

- **GIVEN** a browser page that loads the client
- **WHEN** the page starts
- **THEN** one record carries level `info` and a start message

#### Scenario: An uncaught error writes one record

- **GIVEN** a loaded page with the two global listeners
- **WHEN** an uncaught error reaches the global object
- **THEN** one record carries level `error` and the error value
- **AND** the page keeps rendering

