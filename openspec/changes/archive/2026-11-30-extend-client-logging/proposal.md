## Why

The browser logger from `add-structured-logging` filters levels and writes each console line with hand-written code. The client also writes only its start record and its two global error records. A browser batch also reaches the server without an identifier. An operator then cannot tie a client line to the request record of the batch that carried it. `loglevel` covers the level filter and the console dispatch with one small package, and one correlation id closes the gap between the two log files.

## What Changes

- Install `loglevel` `1.9.2` and replace the hand-written level rank and console dispatch in `apps/pentix-web/src/logging/logger.ts` with one named `loglevel` instance per browser logger. The `BrowserLogger` and `ILogger` contracts keep their current call form.
- Add `onRecord` to the browser logger options, so one extra sink can receive each kept record. `Sentry` uses that seam in the next change.
- Add `correlationId` to `BrowserLogger`, generated once per logger. Every batch carries it in an `X-Correlation-ID` request header.
- Add `packages/pentix-core/src/correlation.ts` with the header name and the one accept rule, so the server and the browser read the same contract.
- Read `X-Correlation-ID` in one server middleware. The middleware echoes the id on every response, accepts a valid incoming value, and generates one when the header is absent or invalid.
- Add the effective `correlationId` to every request record, to the unhandled error record, and to every client sink record.
- Document the header on `POST /v1/client-logs` in the OpenAPI document and name correlation ids in the document description.
- Add client records at the game phase changes, the game-over result, the settings changes, and the level changes.
- Add client records at the statistics popup, the demo board finish, and the demo board swap. A pure `engine/logEvents.ts` module holds the transition rules, so a test covers them without a DOM.
- Update `README.md`, `docs/foundation.md`, and `GLOSSARY.md`.

The change is additive at the API level. An older client batch without the header still answers `202`, and an old build ignores a header it does not know. No settings key, no stored row, and no route body changes.

## Capabilities

### New Capabilities

- `log-correlation`: the `X-Correlation-ID` contract, its generation, its server echo, and its reach into every server record.

### Modified Capabilities

- `client-logging`: `loglevel` replaces the hand-written level and console code. The browser logger exposes its correlation id and an `onRecord` sink. Every batch carries the header, and the client writes the game and demo records.
- `logging`: every request record and the unhandled error record carries `correlationId`.
- `api-reference`: the client log operation documents the `x-correlation-id` request header, and the document description names correlation ids.

## Impact

- Code: new `packages/pentix-core/src/correlation.ts` and `apps/pentix-web/src/engine/logEvents.ts`, plus new `apps/pentix-web/src/games/pentix/useGameEventLog.ts` and `apps/pentix-web/src/logging/clientLogger.ts`. Changed files are `packages/pentix-core/src/index.ts`, `apps/pentix-web/src/logging/logger.ts`, `apps/pentix-web/src/main.tsx`, `apps/pentix-web/src/games/pentix/Game.tsx`, `DemoBoard.tsx`, `apps/pentix-server/src/app.ts`, `client-logs.ts`, `api/routes.ts`, and `api/docs.ts`.
- API: one optional request header on `POST /v1/client-logs`, and one response header `X-Correlation-ID` on every response. No route body and no status code changes.
- Dependencies: `loglevel` `1.9.2` for the browser. It has no dependencies, ships its own type declarations, and weighs `1.4` KB minified and gzipped.
- Tests: the `loglevel` level filter, the header on a batch, and the correlation id on the sink line. The tests also cover the server echo on a success and on a `500`. They cover the header accept and reject rules and the event table of `logEvents.ts`.
- Operations: a reader can join a client line to the request record of its batch on `correlationId`. The log file shape gains one context key, so an existing parser still reads the earlier keys.

## Rollback Plan

1. Stop the server.
2. Start the previous build. It ignores the `x-correlation-id` header, writes no `correlationId` context key, and answers the client batch as before.
3. A browser build from the new version keeps playing. Its batch answer stays `202`, and it drops the batch on any other answer, because the browser logger never throws.
4. Remove `loglevel` and restore the earlier level rank and console calls in `logger.ts` to roll back the client too.
5. No stored row, no stored column, no settings key, and no route body changes, so the data file and the backup command keep their behavior.
