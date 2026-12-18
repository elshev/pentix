# client-logging Specification

## Purpose

Define the browser logger, its buffer and its batch delivery to `PentixServer`. Define the `POST /v1/client-logs` contract, the server sink that writes one client batch, and the game and demo records of the browser client.
## Requirements
### Requirement: The browser client implements ILogger over the console and a buffer

`apps/pentix-web/src/logging/logger.ts` SHALL export `createBrowserLogger(options)` and return a `BrowserLogger`. `BrowserLogger` SHALL extend `ILogger` with `flush(): Promise<void>`, `readonly correlationId: string`, and `readonly pendingRecords: readonly LogRecord[]`.

The factory SHALL build one `loglevel` logger with one unique name per `BrowserLogger` value. It SHALL assign the `methodFactory` of that logger and SHALL then call `setLevel(level, false)`. The `false` value SHALL keep the level out of browser storage. `loglevel` SHALL hold the level filter.

A call at or above the configured level SHALL reach the factory. The factory SHALL write one line with the matching console method and SHALL append one `LogRecord` to the buffer. A call below the level SHALL write nothing.

An `error` call SHALL reach the console as the message, the error value, and the context. A `debug`, `info`, or `warn` call SHALL reach the console as the message and the optional context.

`LogRecord` SHALL carry `time` as a UTC date string, `level`, `message`, and the optional `context` and `error`. The error part SHALL carry `name`, `message`, and the optional `stack`.

The buffer SHALL hold at most `maxRecordCount` records. A record beyond that count SHALL drop the oldest record first.

The factory SHALL accept an optional `onRecord(record)` sink and SHALL call it once per kept record. A sink failure SHALL NOT reach the caller.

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

#### Scenario: An error line carries the error beside the message

- **GIVEN** a browser logger with a stub console
- **WHEN** a caller writes `error('Request failed', new Error('boom'), { userId })`
- **THEN** the stub console receives the message, the error, and the context
- **AND** the buffer record carries the error name `Error` and its context

#### Scenario: The buffer drops the oldest record

- **GIVEN** a browser logger with `maxRecordCount` `2`
- **WHEN** a caller writes three records
- **THEN** the buffer holds the second and the third record

#### Scenario: A sink receives each kept record

- **GIVEN** a browser logger with one `onRecord` sink
- **WHEN** a caller writes two records at or above the level
- **THEN** the sink receives two records in call order

#### Scenario: A failed flush keeps the page running

- **GIVEN** a browser logger whose `send` function rejects
- **WHEN** a caller flushes
- **THEN** `flush()` resolves
- **AND** the stub console receives one warning
- **AND** the buffer holds no record

### Requirement: The browser client delivers records in one batch request

The browser logger SHALL flush when the buffer reaches `batchSize` records or when `flushIntervalMs` elapses, whichever comes first.

A flush SHALL send `POST` to the client log endpoint with the header `content-type: application/json`, the header `X-Correlation-ID` set to the logger correlation id, the body `{ records }`, and `keepalive` set to `true`. It SHALL clear the buffer after a `202` response. It SHALL drop the batch after any other response or any network failure.

The factory SHALL keep one correlation id for the life of the logger. It SHALL take the `correlationId` option when the caller passes one. Otherwise it SHALL call `crypto.randomUUID()` and SHALL fall back to `<base36 millis>-<random>` when that function is absent.

The endpoint SHALL be `${origin}/v1/client-logs`, where `origin` comes from `VITE_PENTIX_SERVER_ORIGIN`. An empty value SHALL mean the page origin. `apps/pentix-web/src/logging/endpoint.ts` SHALL hold that rule.

The client SHALL flush once more on `pagehide`.

#### Scenario: The batch size triggers one request

- **GIVEN** a browser logger with `batchSize` `2` and a stub `send` function
- **WHEN** a caller writes two records
- **THEN** one request carries both records
- **AND** the buffer holds no record

#### Scenario: The request carries the correlation id

- **GIVEN** a browser logger with correlation id `run-42` and a stub `send` function
- **WHEN** a caller writes one record and flushes
- **THEN** the request carries `correlationId` `run-42`
- **AND** the default `send` function puts that value in the `X-Correlation-ID` header

#### Scenario: Two loggers keep different ids

- **GIVEN** two browser loggers built without a `correlationId` option
- **WHEN** a caller reads both values
- **THEN** the two values differ

#### Scenario: The endpoint follows the configured origin

- **GIVEN** a build with `VITE_PENTIX_SERVER_ORIGIN` set to `http://127.0.0.1:3100`
- **WHEN** a caller reads the client log endpoint
- **THEN** the endpoint is `http://127.0.0.1:3100/v1/client-logs`

#### Scenario: An empty origin keeps the page origin

- **GIVEN** a build with no `VITE_PENTIX_SERVER_ORIGIN` value
- **WHEN** a caller reads the client log endpoint

### Requirement: The server accepts one validated client log batch

`PentixServer` SHALL serve `POST /v1/client-logs` with tag `Logs`. The body SHALL hold `records` with at least one and at most `100` entries. The operation SHALL document the optional `x-correlation-id` request header.

Each entry SHALL carry `time` as a UTC date string, `level` as one `LogLevel` value, and `message` with `1` to `2000` characters. It SHALL carry an optional `context` with at most `20` keys and `1000` characters per value. It SHALL carry an optional `error` with `name` and `message` of at most `1000` characters each and an optional `stack` of at most `8000` characters.

A valid batch SHALL answer `202` with `{ acceptedRecordCount }`. The count SHALL equal the number of records in the batch. The route SHALL pass the records and the request correlation id to `ClientLogService` before it answers.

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

`write(records, correlationId)` SHALL write one sink record per input record at the input level. Each sink record SHALL carry the input `message`, the input context plus `source` `client` and `clientTime` set to the input `time`, and the input error as the error value. When the caller passes a correlation id, each sink record SHALL also carry `correlationId`. That field SHALL win over a context key of the same name.

`write` SHALL return the written `acceptedRecordCount`. A sink failure SHALL NOT change the `202` answer.

#### Scenario: One batch writes one line per record

- **GIVEN** a server whose client sink writes to a temporary log directory
- **WHEN** a client posts two records
- **THEN** one `*-client.log` file in that directory holds two lines
- **AND** each line carries `source` `client` and its `clientTime`
- **AND** the response body carries `acceptedRecordCount` `2`

#### Scenario: Every line carries the request correlation id

- **GIVEN** a server whose client sink writes to a temporary log directory
- **WHEN** a client posts one record with `X-Correlation-ID: run-42`
- **THEN** the client file line carries `correlationId` `run-42`

#### Scenario: A server without a client sink stays silent

- **GIVEN** a `createPentixServer` call with no `clientLogger`
- **WHEN** a client posts one valid batch
- **THEN** the status is `202`
- **AND** no log file appears

### Requirement: The browser logs its start and its uncaught errors

`apps/pentix-web/src/logging/clientLogger.ts` SHALL export one `BrowserLogger` value for the page. `apps/pentix-web/src/main.tsx` SHALL import it, SHALL write one `info` record at start, and SHALL register the two global listeners on it.

`main.tsx` SHALL register one `error` listener and one `unhandledrejection` listener on the browser global object. Each listener SHALL write one `error` record with the message and the error value.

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

### Requirement: The browser writes game and demo records from one event table

`apps/pentix-web/src/engine/logEvents.ts` SHALL export `GameLogEvent`, `describeGameEvent(previous, next)`, and `describeDemoBoardEvent(previous, next)`. A `GameLogEvent` SHALL carry `level`, `message`, and `context`. Each describe function SHALL return one event or `undefined`.

The phase and settings rows SHALL be these. A phase change SHALL win over a settings change, and a settings change SHALL win over a session level change. One state change SHALL write one record.

| Change | Level | Message | Context |
| --- | --- | --- | --- |
| `demo` or `demo-paused` to `playing` | `info` | `Game started` | `level` |
| `game-over` to `playing` | `info` | `Game restarted` | `level` |
| `playing` to `paused` | `info` | `Game paused` | `level`, `score` |
| `paused` to `playing` | `info` | `Game resumed` | `level`, `score` |
| `playing` or `paused` to `game-over` | `info` | `Game over` | `score`, `level`, `clearedLineCount`, `blockCount` |
| any phase except `demo-over` and `demo-paused` to `demo` | `info` | `Demo started` | `engineId` |
| `demo` to `demo-paused` | `info` | `Demo paused` | `engineId` |
| `demo-paused` to `demo` | `info` | `Demo resumed` | `engineId` |
| `demo` to `demo-over` | `info` | `Demo finished` | `engineId`, `demoBoardCount` |
| `demo-over` to `demo` | `info` | `Demo restarted` | `engineId` |
| `settings.rotateDirection` | `info` | `Rotation direction changed` | `rotateDirection` |
| `settings.showNextPiece` | `info` | `Next piece display changed` | `showNextPiece` |
| `settings.startingLevel` | `info` | `Starting level changed` | `level` |
| `session.statistics.level` | `debug` | `Level changed` | `level` |

A demo board status change from `active` to `game-over` SHALL write `Demo board finished` at `info` with `boardId`, `engineId`, `score`, `level`, and `clearedLineCount`.

`apps/pentix-web/src/games/pentix/useGameEventLog.ts` SHALL call `describeGameEvent` with the previous state and the next state in one effect, and it SHALL write the returned event to the page logger. `Game.tsx` and `DemoBoard.tsx` SHALL use it.

`DemoBoard.tsx` SHALL write `Demo boards swapped` at `info` with `boardId` and `engineId` when a caller swaps its board. The statistics popup SHALL write `Statistics opened` and `Statistics closed` at `debug` with `phase`.

A tick, a move, a rotation, or a frame SHALL write no record.

#### Scenario: A game start writes one record

- **GIVEN** a state in the `demo` phase
- **WHEN** the next state is in the `playing` phase
- **THEN** one event carries `info`, `Game started`, and the session level

#### Scenario: A game over carries the result

- **GIVEN** a state in the `playing` phase
- **WHEN** the next state is in the `game-over` phase
- **THEN** one event carries `info` and `Game over`
- **AND** its context carries `score`, `level`, `clearedLineCount`, and `blockCount`

#### Scenario: A demo pause writes one record

- **GIVEN** a state in the `demo` phase
- **WHEN** the next state is in the `demo-paused` phase
- **THEN** one event carries `info`, `Demo paused`, and the engine id

#### Scenario: A demo resume writes one record

- **GIVEN** a state in the `demo-paused` phase
- **WHEN** the next state is in the `demo` phase
- **THEN** one event carries `info`, `Demo resumed`, and the engine id

#### Scenario: A settings change writes one record

- **GIVEN** a state whose rotation direction is `counterclockwise`
- **WHEN** the next state holds `clockwise`
- **THEN** one event carries `Rotation direction changed` and `clockwise`

#### Scenario: A quiet tick writes nothing

- **GIVEN** a state in the `playing` phase
- **WHEN** the next state changes only the active piece
- **THEN** `describeGameEvent` returns `undefined`

#### Scenario: A finished demo board writes one record

- **GIVEN** a demo board in the `active` status
- **WHEN** the next board state holds the `game-over` status
- **THEN** one event carries `Demo board finished`, the board id, and the engine id

### Requirement: The browser logger reports a failed delivery to one optional sink

`BrowserLoggerOptions` SHALL accept an optional `onDeliveryFailure` sink. The sink SHALL receive the failure reason as `unknown`. The reason SHALL be `false` when the send function rejects the batch, and the caught value when the send function throws.

The logger SHALL call the sink once for the life of the logger instance, at the first failed flush, after it writes the console warning. A successful flush SHALL NOT call the sink.

A sink throw SHALL NOT reach the caller, and the logger SHALL keep its current delivery behavior.

#### Scenario: The first failed flush calls the sink once

- **GIVEN** a browser logger with one `onDeliveryFailure` sink and a `send` function that answers `false`
- **WHEN** a caller writes one record and flushes
- **THEN** the sink receives one call with the reason `false`
- **AND** the stub console receives one warning

#### Scenario: A second failure calls no second time

- **GIVEN** a browser logger with one `onDeliveryFailure` sink and a `send` function that answers `false`
- **WHEN** a caller fails two flushes
- **THEN** the sink receives one call

#### Scenario: A successful flush calls no sink

- **GIVEN** a browser logger with one `onDeliveryFailure` sink and a `send` function that answers `true`
- **WHEN** a caller writes one record and flushes
- **THEN** the sink receives no call

#### Scenario: A throwing sink keeps the page running

- **GIVEN** a browser logger whose sink throws and whose `send` function throws
- **WHEN** a caller writes one record and flushes
- **THEN** `flush()` resolves
- **AND** the buffer holds no record

