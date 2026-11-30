## Why

`PentixServer` writes six `console.log` lines at startup and one `console.error` in the request error handler. The browser client writes nothing. No record survives the process, so an operator cannot review a startup failure, a slow request, or a failed demo run after the fact. The client also cannot report a browser error to the server.

## What Changes

- Add `ILogger` and the log record types to `packages/pentix-core/src/logging.ts`, so the server and the browser client share one contract.
- Add `createNoopLogger()` and `createMemoryLogger()` to the same module, so a caller without a sink and a test can both use one contract.
- Install `pino` and add `apps/pentix-server/src/logging.ts`, which implements `ILogger` on a Pino instance with two destinations: standard output and one JSON-lines file.
- Name each log file with the UTC start stamp, `20261130-100000-server.log` and `20261130-100000-client.log`, under the `logDirectory` app setting. Every server start creates a new pair of files.
- Rotate one file at 10 MiB, so a long run starts a new stamped file, and keep the newest 14 files of each kind.
- Add the optional `logDirectory` key to `apps/pentix-server/settings.json`, with the default `../../logs` and the `PENTIX_LOG_DIRECTORY` override.
- Replace every `console.log` in `main.ts` and the `console.error` in `app.ts` with logger calls.
- Add HTTP request records to `createPentixApp`, with the method, the path, the status code, and the duration.
- Add records to the lifecycle, the demo-run service, the high-score service, and the SQLite store.
- Add `POST /v1/client-logs` and `apps/pentix-server/src/client-logs.ts`, so a browser batch enters the stamped client file.
- Add `apps/pentix-web/src/logging/`, which implements `ILogger` on the browser console and delivers buffered records to `POST /v1/client-logs`.
- Log the client start, every uncaught browser error, and every unhandled rejection.
- Update the OpenAPI document, the API reference page, `README.md`, `docs/foundation.md`, and `GLOSSARY.md`.

The change is additive at the API level, because `POST /v1/client-logs` is a new route. The settings file gains one optional key, so an existing file without it still loads. **BREAKING** for a rollback only: an older build rejects the `logDirectory` key, so the rollback plan restores the two-key settings file first.

## Capabilities

### New Capabilities

- `logging`: the `ILogger` contract, the log record form, the Pino server logger, the two log files, the request record, and the server record points.
- `client-logging`: the browser logger, its buffer and batch flush, the `POST /v1/client-logs` contract, and the server sink that writes a client batch to the stamped client file.

### Modified Capabilities

- `server-settings`: a third optional key, `logDirectory`, its default, and the `PENTIX_LOG_DIRECTORY` override.
- `pentix-server-bootstrap`: startup reports the resolved paths through the logger and the server log file instead of `console.log`, and the request error handler writes a log record.
- `api-reference`: the documented endpoint list gains `POST /v1/client-logs`, and its request and response schemas join the generated document.

## Impact

- Code: new `packages/pentix-core/src/logging.ts`, `apps/pentix-server/src/logging.ts`, `apps/pentix-server/src/client-logs.ts`, `apps/pentix-web/src/logging/logger.ts`, and `apps/pentix-web/src/logging/endpoint.ts`. Changed files are `packages/pentix-core/src/index.ts`, `apps/pentix-server/src/main.ts`, `app.ts`, `server.ts`, `demo-runs.ts`, `high-scores.ts`, `settings.ts`, `storage/sqlite.ts`, `api/routes.ts`, `api/schemas.ts`, `api/docs.ts`, `settings.json`, and `apps/pentix-web/src/main.tsx`.
- API: one additive route, `POST /v1/client-logs`, with a `202` response that carries `acceptedRecordCount`. No existing route changes.
- Data: one new folder, `logs/`, outside the data file. The folder is already ignored by `.gitignore`. No table and no data file change, and the backup command keeps its behavior.
- Dependencies: `pino` for the server. The browser client uses `fetch` and no new package.
- Tests: the logger contract, the settings default and override, and the stamped file output. They also cover the size rotation and the file-count retention. The remaining tests cover the request and lifecycle records, the client-log route contract, its file output, and the browser buffer and flush.
- Operations: each start adds one file per kind, and one long run adds a file per 10 MiB. The folder keeps the newest 14 files of each kind and drops the oldest. A dropped file is lost history, not a failed write.

## Rollback Plan

1. Stop the server.
2. Restore `apps/pentix-server/settings.json` to the two-key form, because the older loader rejects an unknown key.
3. Start the previous build. It writes its startup lines to standard output and ignores `logs/`.
4. Keep or delete `logs/`. The folder holds no state that another component reads, so a delete loses only history.
5. No stored row and no stored column changes. The data file and the backup command keep their earlier behavior.

A rollback also reverts `POST /v1/client-logs`. A browser build from the new version then receives `404` for its batch, drops the batch, and keeps playing, because the client logger never throws.

## Affected Teams

- The server owners, who add the Pino adapter, the log directory setting, the client-log sink, and the record points.
- The browser client owners, who own the browser logger, the endpoint origin, and the delivery policy.
- The operations owners, who read `logs/` and decide when a rotation task becomes necessary.
