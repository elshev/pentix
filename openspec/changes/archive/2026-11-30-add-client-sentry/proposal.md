## Why

The browser client writes log records to `POST /v1/client-logs`, and the server stores them. An operator can read what the page did, but a record holds a short error name, a message, and a stack string. It holds no event grouping, no user-side detail, and no page tag. A recurring browser failure therefore stays a set of separate log lines. A small Sentry client gives one grouped event per failure with tags, extra values, and breadcrumbs.

## What Changes

- Install `@micro-sentry/browser` `7.1.1` as a root dependency. The package is a tiny Sentry client, and the browser app is its only consumer.
- Add `apps/pentix-web/src/logging/sentry.ts` with one `ClientErrorReporter` contract and one `createMicroSentryReporter(options)` factory. The factory builds one `BrowserMicroSentryClient`.
- Read `VITE_PENTIX_SENTRY_DSN` and `VITE_PENTIX_SENTRY_ENVIRONMENT`. An empty DSN SHALL disable reporting, so a development build and a test send no event.
- Tag every event with the page `correlationId`, the page URL, and the game `phase`. Put the log context into `extra`.
- Report an uncaught error and an unhandled rejection from the two global listeners in `main.tsx`, beside the existing log record.
- Report a failed client log delivery once, because the server then holds no record of the loss.
- Feed each kept log record into the Sentry breadcrumb list through the existing `onRecord` sink. A breadcrumb gives the event the record sequence that led to it.
- Add `reportFailure(message, error, context)` as the one call that writes the log record and the Sentry event together.
- Update `README.md`, `docs/foundation.md`, and `GLOSSARY.md`.

The change is additive. No server route, no stored row, no settings key, and no existing log record shape changes. A page without a DSN sends no Sentry event and keeps its current behavior.

## Capabilities

### New Capabilities

- `client-error-reporting`: the `ClientErrorReporter` contract, the micro-sentry browser client, the DSN and environment keys, the page tags, the error and message calls, and the breadcrumb sink.

### Modified Capabilities

- `client-logging`: the browser logger gains one optional `onDeliveryFailure` sink. The existing record, buffer, batch, and warning behavior stays the same.

## Impact

- Code: new `apps/pentix-web/src/logging/sentry.ts`. Changed files are `apps/pentix-web/src/logging/logger.ts`, `apps/pentix-web/src/logging/clientLogger.ts`, `apps/pentix-web/src/main.tsx`, and `apps/pentix-web/src/games/pentix/useGameEventLog.ts`.
- Dependencies: `@micro-sentry/browser` `7.1.1`, which needs `@micro-sentry/core` and `tslib`. The browser package weighs about `2.27` KB minified and gzipped.
- Configuration: two optional build values, `VITE_PENTIX_SENTRY_DSN` and `VITE_PENTIX_SENTRY_ENVIRONMENT`. An absent value keeps the current behavior.
- Tests: the reporter contract with a stub Sentry client, the disabled path of
  an empty DSN, and the page tags. The tests also cover the error and message
  calls, the breadcrumb sink, and the new logger sink. The suite runs in
  `tests/pentix-web.test.mjs` through `node:test`.
- Operations: a reader of the Sentry project joins an event to the log files on the `correlationId` tag. The Sentry project is external, so the repository holds no event data.
- Teams: the browser client owner writes and reviews the code. The operations owner names the Sentry project and its DSN.


## Rollback Plan

1. Remove the DSN from the build environment and rebuild the page. The reporter then builds no event, and the page keeps playing.
2. Revert `apps/pentix-web/src/main.tsx` and `useGameEventLog.ts` to the `clientLogger` calls. The log records then stay as they are today.
3. Remove the `onRecord` breadcrumb sink from `clientLogger.ts`, and remove `apps/pentix-web/src/logging/sentry.ts`.
4. Run `npm uninstall @micro-sentry/browser` to drop the dependency.
5. The server, the data file, the settings file, and the log files need no change, because this change touches the browser build only.
