## 1. Shared logger contract

- [x] 1.1 Add `packages/pentix-core/src/logging.ts` with `LOG_LEVELS`, `LogLevel`, `LogContext`, and `ILogger`, with the four method signatures from the design.
- [x] 1.2 Add `LogErrorRecord` and `LogRecord` to the same module, with `time`, `level`, `message`, and the optional `context` and `error`.
- [x] 1.3 Add `createNoopLogger()`, which returns an `ILogger` with four empty methods.
- [x] 1.4 Add `createMemoryLogger()`, which keeps every record in call order and exposes the records on a `records` property.
- [x] 1.5 Export the types, `LOG_LEVELS`, `createNoopLogger`, and `createMemoryLogger` from `packages/pentix-core/src/index.ts`.
- [x] 1.6 Test that the noop logger writes nothing and that the memory logger keeps the four levels in order. Test that each record keeps its error and context, and that a caught `unknown` passes to `error` without a cast.

## 2. Pino server logger

- [x] 2.1 Install `pino` as a dependency and confirm `npm run build:server` compiles against its type declarations.
- [x] 2.2 Add `apps/pentix-server/src/logging.ts` with `createPinoLogger({ service, logDirectory, fileName, level, writeToStdout, clock, maxFileBytes, maxFileCount })`.
- [x] 2.3 Create `logDirectory` with `mkdirSync(..., { recursive: true })`, and add standard output through `pino.multistream` when `writeToStdout` is `true`.
- [x] 2.4 Add `logFileStamp(clock)`, which formats the clock instant in the `utc` zone as `yyyyMMdd-HHmmss`, and the counter that a repeated name gains.
- [x] 2.5 Add `createRotatingFileSink({ logDirectory, fileName, clock, maxFileBytes, maxFileCount })` with `write(line)` and `close()`, a default of `10485760` bytes and `14` files, the size rule, and the oldest-file delete.
- [x] 2.6 Name each file `<stamp>-<fileName>` and open a new file per factory call. Open a new stamped file when a line would pass the size cap.
- [x] 2.7 Match only the files of its own `fileName` during retention, and leave the other kind in place.
- [x] 2.8 Set `base` to `{ service }`, `messageKey` to `message`, the ISO timestamp function, and the level formatter, and merge the call context under one `context` key.
- [x] 2.9 Narrow the error value: an `Error` writes `err` with `type`, `message`, and `stack`, and any other value writes `err` with `type` and a stable text form.
- [x] 2.10 Catch a sink failure, write one `console.warn` for the logger instance, and return without a throw.
- [x] 2.11 Add `readLogLevel(env)`, which accepts `debug`, `info`, `warn`, and `error` from `PENTIX_LOG_LEVEL` and returns `info` for an absent or unknown value.
- [x] 2.12 Test one file line with `level`, `service`, `message`, `context`, and a `time` that matches `UTC_DATE_PATTERN`.
- [x] 2.13 Test the stamped name, the second file of a repeated stamp, the size rotation, the file-count retention, and the other-kind file that stays. Test the `err` fields, the level filter, and the missing-folder creation.

## 3. App settings

- [x] 3.1 Add `logDirectory` to `PentixServerSettings` and to the return value of `loadPentixServerSettings()`.
- [x] 3.2 Split the key list into the required `dataFile` and `backupDirectory` keys and the optional `logDirectory` key, and keep the unknown-key rule.
- [x] 3.3 Resolve `logDirectory` as the other two paths do, default it to `../../logs` against the settings folder, and read `PENTIX_LOG_DIRECTORY`.
- [x] 3.4 Add `"logDirectory": "../../logs"` to `apps/pentix-server/settings.json`.
- [x] 3.5 Test the shipped value, the default of a two-key file, the environment override, and the rejection of an empty value.

## 4. Client log sink and route

- [x] 4.1 Add `apps/pentix-server/src/client-logs.ts` with `ClientLogService`, `write(records)`, the `source` and `clientTime` fields, and the `acceptedRecordCount` result.
- [x] 4.2 Add the batch caps as exported constants: `CLIENT_LOG_MAX_RECORD_COUNT` `100`, the message cap `2000`, the context key cap `20`, the context value cap `1000`, and the stack cap `8000`.
- [x] 4.3 Add `LogErrorSchema`, `LogRecordSchema`, `ClientLogBatchSchema`, and `ClientLogReceiptSchema` to `api/schemas.ts`. Read `time` through `isUtcDate` and `level` through `LOG_LEVELS`.
- [x] 4.4 Add the `POST /v1/client-logs` route with tag `Logs`, the `202` and `400` responses, and the handler that calls `ClientLogService.write`.
- [x] 4.5 Append the route to `PENTIX_ROUTE_CONFIGS` and pass the service through `buildPentixRoutes` and `createPentixApp`.
- [x] 4.6 Mention client logs in the `info.description` of `api/docs.ts`.
- [x] 4.7 Test `202` with `acceptedRecordCount`, the two-line file output with `source` and `clientTime`, `400` for `101` records, `400` for an unknown level, and no file write after a `400`.
- [x] 4.8 Extend the OpenAPI contract test, so the new route matches its schema and the route set equality still holds.

## 5. Server wiring and record points

- [x] 5.1 Add `logger?: ILogger` and `clientLogger?: ILogger` to `PentixServerContext`, and default each to `createNoopLogger()`.
- [x] 5.2 Build the server logger and the client sink in `main.ts` from the resolved `logDirectory`, with `service` `pentix-server` and `pentix-web`, and the `fileName` values `server.log` and `client.log`.
- [x] 5.3 Replace the six `console.log` calls in `main.ts` with the startup records of the spec, and keep the settings failure on standard error with exit code `1`.
- [x] 5.4 Add the request middleware to `createPentixApp` with `method`, `path`, `statusCode`, and `durationMs`, and the level rule from the spec.
- [x] 5.5 Write one `error` record in `app.onError` with the error value, the method, and the path, before the `500` answer.
- [x] 5.6 Write the load record in `PentixGameLifecycle.load()` with `userCount`, `gameCount`, and `sessionCount`.
- [x] 5.7 Write one record in `createUser`, `createGame`, and `createSession`, and one record when a session reaches `game-over`.
- [x] 5.8 Write the run start, run end, and run failure records in `DemoRunService`.
- [x] 5.9 Write one `error` record in `HighScoreService.submit()` before it rethrows a repository rejection.
- [x] 5.10 Write the open record in `createSqliteStorage` with `dataFile` and `schemaVersion`.
- [x] 5.11 Test the request level per status code and the error record. Test the load counts, the finished-session record, the failed-run record, and the silent default.

## 6. Browser logger

- [x] 6.1 Add `apps/pentix-web/src/logging/endpoint.ts` with `clientLogEndpoint(origin)`, which returns `${origin}/v1/client-logs` and reads `VITE_PENTIX_SERVER_ORIGIN` with the page origin as the empty default.
- [x] 6.2 Add `apps/pentix-web/src/logging/logger.ts` with `BrowserLogger`, `createBrowserLogger(options)`, and the console plus buffer behavior of the spec.
- [x] 6.3 Build each record with `utcDateFromInstant(utcInstantNow())`, and narrow an error value to `name`, `message`, and the optional `stack`.
- [x] 6.4 Flush at `batchSize` or `flushIntervalMs`, post `{ records }` with `keepalive`, clear on `202`, and drop the batch on any other outcome with one `console.warn`.
- [x] 6.5 Keep the buffer at `maxRecordCount` and flush once on `pagehide`.
- [x] 6.6 Create the logger in `main.tsx`, write one start record, and register the `error` and `unhandledrejection` listeners.
- [x] 6.7 Test the console and buffer writes, the level filter, the oldest-record drop, the batch request, the endpoint origin, and the failed flush.

## 7. Documentation and test run

- [x] 7.1 Update `README.md` with the logger, the stamped file names, the one-file-per-start rule, the rotation and retention, the log directory, the client endpoint, and `VITE_PENTIX_SERVER_ORIGIN`.
- [x] 7.2 Update `docs/foundation.md` with the logger contract, the Pino adapter, the rotating sink and its retention, the request record, and the client delivery path.
- [x] 7.3 Update `GLOSSARY.md` with entries for the logger, the log record, the log context, the log directory, and the log file rotation. Add the server log file, the client log file, and the client log batch entries. Add `logDirectory` to the app settings entry.
- [x] 7.4 Run `openspec validate add-structured-logging --type change --strict`.
- [x] 7.5 Run `python .cline/skills/asd-ste100/scripts/ste-lint.py` on every changed spec, `README.md`, `docs/foundation.md`, and `GLOSSARY.md`, and fix every new violation.
- [x] 7.6 Run `npm run build`, `npm test`, and `npm run lint`, and fix every failure.
- [x] 7.7 Start the server with a temporary settings file and log directory. Send one user request and one client log batch. Read the newest `-server.log` and `-client.log` files and assert their records.
