# client-error-reporting Specification

## Purpose
TBD - created by archiving change add-client-sentry. Update Purpose after archive.
## Requirements
### Requirement: The browser client exposes one error reporter

`apps/pentix-web/src/logging/sentry.ts` SHALL export the `ClientErrorReporter` contract and the `createMicroSentryReporter(options)` factory.

`ClientErrorReporter` SHALL carry `enabled`, `reportError(error, context?)`, `reportMessage(message, level, context?)`, `addBreadcrumb(record)`, and `setPhase(phase)`.

The options SHALL carry `dsn`, `environment`, `correlationId`, `pageUrl`, and an optional `client`. The `client` value SHALL be structurally typed to the members that the reporter calls, so a test passes one stub.

The factory SHALL build one `BrowserMicroSentryClient` from `@micro-sentry/browser` when `dsn` is not empty. The factory SHALL build no client when `dsn` is empty, and it SHALL return a reporter whose `enabled` is `false`.

A reporter call SHALL NOT throw. A client failure SHALL reach no caller.

#### Scenario: A configured DSN builds one enabled reporter

- **GIVEN** a `createMicroSentryReporter` call with a non-empty `dsn` and one stub client
- **WHEN** a caller reads `enabled`
- **THEN** the value is `true`
- **AND** the reporter keeps the stub client

#### Scenario: An empty DSN disables the reporter

- **GIVEN** a `createMicroSentryReporter` call with an empty `dsn`
- **WHEN** a caller reads `enabled` and reports one error
- **THEN** the value is `false`
- **AND** no client call happens

#### Scenario: A client failure reaches no caller

- **GIVEN** a reporter whose stub client throws from `report`
- **WHEN** a caller reports one error
- **THEN** the call returns without a throw

### Requirement: Every event carries the page tags and the report context

The factory SHALL set three tags on the client. The tags SHALL be `correlationId` from the option, `app` with the value `pentix-web`, and `url` from the option.

`setPhase(phase)` SHALL set the `phase` tag to the value. Every event after that call SHALL carry it.

`reportError` and `reportMessage` SHALL put the report context into `extra`, so that set replaces the earlier `extra` values. The report context SHALL NOT become a tag.

`reportMessage` SHALL pass the micro-sentry severity of the level. The severity SHALL be `debug` for `debug`, `info` for `info`, `warning` for `warn`, and `error` for `error`.

#### Scenario: An error event carries the page tags

- **GIVEN** a reporter with correlation id `run-42` and page URL `http://localhost:5173/`
- **WHEN** a caller reports one error with the context `{ score: 120 }`
- **THEN** the client event carries the tag `correlationId` `run-42`
- **AND** it carries the tag `app` `pentix-web`
- **AND** it carries the tag `url` `http://localhost:5173/`
- **AND** its `extra` holds `score` `120`

#### Scenario: The phase tag follows the last phase

- **GIVEN** a reporter with no phase value
- **WHEN** a caller sets the phase `playing` and reports one error
- **THEN** the client event carries the tag `phase` `playing`

`apps/pentix-web/src/games/pentix/useGameEventLog.ts` SHALL call `clientErrorReporter.setPhase` with the next phase when the phase of the state changes.

#### Scenario: A phase change updates the page tag

- **GIVEN** a game state in the `demo` phase
- **WHEN** the next state holds the `playing` phase
- **THEN** the page reporter holds the phase `playing`

#### Scenario: A warn message uses the warning severity

- **GIVEN** a reporter with one stub client
- **WHEN** a caller writes `reportMessage('Delivery failed', 'warn')`
- **THEN** the stub client receives the message and the severity `warning`

### Requirement: A non-Error value becomes a reportable error

`reportError` SHALL accept `unknown`. An `Error` value SHALL reach the client unchanged. Any other value SHALL reach the client as an `Error` whose message is the text form of the value. A value with a `name` or a `stack` string SHALL keep both on the new error.

#### Scenario: A string reason becomes an error with that text

- **GIVEN** a reporter with one stub client
- **WHEN** a caller writes `reportError('boom')`
- **THEN** the stub client receives an `Error`
- **AND** its message is `boom`

#### Scenario: An error-like object keeps its stack

- **GIVEN** a reporter with one stub client
- **WHEN** a caller reports the value `{ name: 'DemoError', message: 'plan failed', stack: 'at plan' }`
- **THEN** the stub client receives an `Error`
- **AND** its name is `DemoError` and its stack is `at plan`

### Requirement: The page reports its uncaught errors

`apps/pentix-web/src/logging/clientLogger.ts` SHALL export `reportFailure(message, error, context?)`. The function SHALL write one `error` log record and SHALL call `clientErrorReporter.reportError`.

`apps/pentix-web/src/main.tsx` SHALL call `reportFailure` from the `error` listener and from the `unhandledrejection` listener. The listeners SHALL keep their current messages. The start record and the `pagehide` flush SHALL stay as they are.

A failed report SHALL NOT stop the page from rendering or from playing.

#### Scenario: An uncaught error writes a record and an event

- **GIVEN** a loaded page with the two global listeners
- **WHEN** an uncaught error reaches the global object
- **THEN** one log record carries level `error` and the error value
- **AND** one Sentry event carries that error value

#### Scenario: A rejection reason writes an error event

- **GIVEN** a loaded page with the two global listeners
- **WHEN** a promise rejects with the string `boom`
- **THEN** one Sentry event carries an error with the message `boom`
- **AND** the page keeps rendering

### Requirement: Each kept log record becomes a breadcrumb

`clientLogger.ts` SHALL pass one `onRecord` sink to `createBrowserLogger`. The sink SHALL call `clientErrorReporter.addBreadcrumb`.

`addBreadcrumb(record)` SHALL call the client breadcrumb method with the record message, the severity of the record level, the category `log`, and one `data` value. The `data` value SHALL hold the record context and its `time` as `time`. The severity rule SHALL match the message rule of this spec.

A breadcrumb SHALL NOT change the batch of the logger.

#### Scenario: An info record becomes one breadcrumb

- **GIVEN** a page reporter with one stub client
- **WHEN** the logger writes `info('Game started', { level: 9 })`
- **THEN** the stub client receives one breadcrumb
- **AND** its message is `Game started` and its level is `info`
- **AND** its `data` holds `level` `9`

#### Scenario: An error record carries the error severity

- **GIVEN** a page reporter with one stub client
- **WHEN** the logger writes `error('Game failed', new Error('boom'))`
- **THEN** the stub client receives one breadcrumb with the level `error`

#### Scenario: A breadcrumb keeps the batch unchanged

- **GIVEN** a page logger with two records and a stub `send` function
- **WHEN** a caller flushes
- **THEN** one request carries both records

### Requirement: The reporter reads its two build values

`apps/pentix-web/src/logging/sentry.ts` SHALL expose `configuredSentryDsn()` and `configuredSentryEnvironment()`.

`configuredSentryDsn()` SHALL read `VITE_PENTIX_SENTRY_DSN`. `configuredSentryEnvironment()` SHALL read `VITE_PENTIX_SENTRY_ENVIRONMENT`. An absent value SHALL return an empty string. Both functions SHALL read the value at call time, so a test runs without Vite.

An empty environment value SHALL pass no `environment` option to the client. This change SHALL add no other build value.

#### Scenario: A configured DSN reaches the reporter

- **GIVEN** a build with `VITE_PENTIX_SENTRY_DSN` set to `https://key@example.com/42`
- **WHEN** a caller reads the DSN value
- **THEN** the value is `https://key@example.com/42`

#### Scenario: An absent DSN keeps the reporter silent

- **GIVEN** a build with no `VITE_PENTIX_SENTRY_DSN` value
- **WHEN** a caller reads the DSN value and builds the page reporter
- **THEN** the value is an empty string
- **AND** the reporter `enabled` value is `false`

### Requirement: The page reports a failed client log delivery

`clientLogger.ts` SHALL pass one `onDeliveryFailure` sink to `createBrowserLogger`. The sink SHALL call `clientErrorReporter.reportMessage` with the message `Client log delivery failed`, the level `warn`, and the endpoint as context.

The page SHALL report at most one delivery event for its life, because the logger calls the sink once.

#### Scenario: A rejected batch writes one event

- **GIVEN** a page reporter with one stub client and a `send` function that answers `false`
- **WHEN** a caller writes one record and flushes
- **THEN** the stub client receives one message event
- **AND** its message is `Client log delivery failed`
- **AND** its severity is `warning`

#### Scenario: A second failure writes no second event

- **GIVEN** a page reporter with one stub client and a `send` function that answers `false`
- **WHEN** a caller fails one flush and then fails another flush
- **THEN** the stub client receives one delivery event

