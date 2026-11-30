## 1. Shared correlation contract

- [x] 1.1 Add `packages/pentix-core/src/correlation.ts` with `CORRELATION_ID_HEADER`, `CORRELATION_ID_MAX_LENGTH`, and `CORRELATION_ID_PATTERN` from the design.
- [x] 1.2 Add `normalizeCorrelationId(value)`, which trims the value, rejects a value outside the length range or the pattern, and returns the trimmed value otherwise.
- [x] 1.3 Export the two constants and the function from `packages/pentix-core/src/index.ts`.
- [x] 1.4 Test a valid value, a padded value, a value with a space, and a value of `65` characters in `tests/pentix-core.test.mjs`.

## 2. loglevel in the browser logger

- [x] 2.1 Install `loglevel` `1.9.2` with `npm install loglevel@1.9.2` and confirm `npm run build:web` resolves the package and its type declarations.
- [x] 2.2 Replace `LEVEL_RANK` and the level comparison in `append` in `apps/pentix-web/src/logging/logger.ts` with one named `loglevel` logger per factory call, with one unique name from a module counter.
- [x] 2.3 Assign the `methodFactory` before `setLevel(level, false)`, forward each call to the stub or global console method, and append the record from the call arguments.
- [x] 2.4 Read the record fields by position: `error(message, error, context)` takes three values, and `debug`, `info`, and `warn` take `(message, context)`.
- [x] 2.5 Keep the `ILogger` methods, `flush()`, `pendingRecords`, the buffer cap, the interval flush, the batch flush, and the single delivery warning unchanged.
- [x] 2.6 Update the existing browser logger tests for the new error console shape, and confirm the level filter test still passes.

## 3. Correlation id on the browser logger

- [x] 3.1 Add `correlationId` and `onRecord` to `BrowserLoggerOptions`, and add `readonly correlationId: string` to `BrowserLogger`.
- [x] 3.2 Generate the id with `crypto.randomUUID()` and the `<base36 millis>-<random>` fallback, and take the option value when the caller passes one.
- [x] 3.3 Add `correlationId` to `ClientLogSendRequest`, and set `X-Correlation-ID` from `CORRELATION_ID_HEADER` in the default `fetchSend`.
- [x] 3.4 Call `onRecord` once per kept record inside a `try` block, so a sink failure reaches no caller.
- [x] 3.5 Test the generated ids of two loggers, the explicit id, and the request value. Test the `X-Correlation-ID` header of the default `send` function through a stubbed global `fetch`, the sink call order, the failed flush, and a sink throw.

## 4. One page logger

- [x] 4.1 Add `apps/pentix-web/src/logging/clientLogger.ts` with the one `clientLogger` value from `clientLogEndpoint(configuredClientLogOrigin())`.
- [x] 4.2 Replace the local logger in `apps/pentix-web/src/main.tsx` with the singleton, and keep the start record, the two global listeners, and the `pagehide` flush.

## 5. Server correlation middleware

- [x] 5.1 Add `correlateRequests()` to `apps/pentix-server/src/app.ts`. It SHALL normalize the header, use the normalized value or `v7()`, set `X-Correlation-ID` on the response, and set `correlationId` on the context.
- [x] 5.2 Register the correlation middleware before `logRequests`, and type the app with `OpenAPIHono<{ Variables: { correlationId: string } }>`.
- [x] 5.3 Add `correlationId` to the request record context, and add the same field to the `app.onError` record.
- [x] 5.4 Test the echo of a valid value, the generated value of a request without the header, and the replacement of a malformed value. Test the header on a `404` and a `500` answer, and the record value on a success and on an error.

## 6. Client log sink and route

- [x] 6.1 Add the optional `correlationId` argument to `ClientLogService.write`, and spread it into each sink record context after the input context.
- [x] 6.2 Pass the request correlation id from the `POST /v1/client-logs` handler to `ClientLogService.write`.
- [x] 6.3 Declare the optional `x-correlation-id` header on the client log route, with the accepted length and characters in its description.
- [x] 6.4 Name the correlation id and the `X-Correlation-ID` response header in the `info.description` of `api/docs.ts`.
- [x] 6.5 Test the `correlationId` on the client file line and the header in the generated OpenAPI document.

## 7. Client game and demo records

- [x] 7.1 Add `apps/pentix-web/src/engine/logEvents.ts` with `GameLogEvent`, `describeGameEvent`, and `describeDemoBoardEvent`, and the phase, settings, level, and demo board rows of the spec.
- [x] 7.2 Apply the precedence rule: a phase change wins over a settings change, and a settings change wins over a level change.
- [x] 7.3 Add `apps/pentix-web/src/games/pentix/useGameEventLog.ts`, which keeps the previous state in a ref and writes the described event to `clientLogger`.
- [x] 7.4 Call `useGameEventLog` in `Game.tsx` and call the demo board variant in `DemoBoard.tsx`.
- [x] 7.5 Write `Demo boards swapped` in the `DemoBoard` double-click handler, and write `Statistics opened` and `Statistics closed` from the statistics popup in `Game.tsx`.
- [x] 7.6 Test the phase rows of the event table: start, restart, pause, resume, game over, demo start, demo finish, and demo restart. Test the settings rows, the level row, a quiet tick, and a finished demo board in `tests/pentix-web.test.mjs`.

## 8. Documentation and test run

- [x] 8.1 Update `README.md` with the `loglevel` level filter, the page correlation id, the `X-Correlation-ID` header, the response echo, and the client record points.
- [x] 8.2 Update `docs/foundation.md` with the `loglevel` integration, the correlation middleware, the record fields, and the event table.
- [x] 8.3 Update `GLOSSARY.md` with entries for the correlation id, the browser logger level filter, and the client log batch header.
- [x] 8.4 Run `openspec validate extend-client-logging --type change --strict`.
- [x] 8.5 Run `python .cline/skills/asd-ste100/scripts/ste-lint.py` on every changed spec, `README.md`, `docs/foundation.md`, and `GLOSSARY.md`, and fix every new violation.
- [x] 8.6 Run `npm run build`, `npm test`, and `npm run lint`, and fix every failure.
- [x] 8.7 Start the server with a temporary settings file and log directory. Send one request with and one request without `X-Correlation-ID`, and one client batch. Read the newest `-server.log` and `-client.log` files and assert the echo and the records.
