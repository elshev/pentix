## 1. Dependency and build values

- [x] 1.1 Run `npm install @micro-sentry/browser@7.1.1` and confirm that
      `node_modules/@micro-sentry/browser/index.d.ts` exports
      `BrowserMicroSentryClient` and `BrowserSentryClientOptions`.
- [x] 1.2 Run `npm run build:web` and confirm that the package resolves from
      `apps/pentix-web` with no type error.
- [x] 1.3 Add `configuredSentryDsn()` and `configuredSentryEnvironment()` to
      `apps/pentix-web/src/logging/sentry.ts`. Each function SHALL read
      `import.meta.env` through the guarded cast of `endpoint.ts` and SHALL
      return an empty string for an absent value.

## 2. The reporter module

- [x] 2.1 Add the `SentryEventClient` structural interface with `setTags`,
      `setTag`, `setExtras`, `captureMessage`, `report`, and `addBreadcrumb`.
- [x] 2.2 Add the `ClientErrorReporter` interface and
      `MicroSentryReporterOptions` from the design. The options SHALL carry
      `dsn`, `environment`, `correlationId`, `pageUrl`, and an optional
      `client`.
- [x] 2.3 Add `createMicroSentryReporter(options)`. It SHALL build one
      `BrowserMicroSentryClient` only when `dsn` is not empty and no `client`
      arrives, and it SHALL return `enabled` `false` otherwise.
- [x] 2.4 Set the three page tags once: `correlationId`, `app` `pentix-web`, and
      `url` from `pageUrl`. Read `pageUrl` from `globalThis.location?.href` with
      an empty-string fallback.
- [x] 2.5 Add the level map `debug`, `info`, `warning`, `error`, and use it from
      `reportMessage` and `addBreadcrumb`.
- [x] 2.6 Add `toReportableError(value)` from the design, and use it from
      `reportError`.
- [x] 2.7 Add `setExtras` before each `report` and `captureMessage` call, and
      add `setPhase` for the `phase` tag.
- [x] 2.8 Wrap every client call in one `try` block, so a reporter call never
      throws.
- [x] 2.9 Map a `LogRecord` onto one breadcrumb with `category` `log`, the
      record message, the mapped level, and `data` with the context and `time`.

## 3. The logger delivery sink

- [x] 3.1 Add `onDeliveryFailure?: (reason: unknown) => void` to
      `BrowserLoggerOptions` in `apps/pentix-web/src/logging/logger.ts`.
- [x] 3.2 Call the sink from `warnDelivery()` after the console warning. Call it
      once per logger, with `false` for a rejected batch and the caught value
      for a thrown send. Wrap the call in one `try` block.

## 4. Page wiring

- [x] 4.1 In `apps/pentix-web/src/logging/clientLogger.ts`, build one
      `clientErrorReporter` from `configuredSentryDsn()`,
      `configuredSentryEnvironment()`, `clientLogger.correlationId`, and the
      page URL.
- [x] 4.2 Pass one `onRecord` sink that calls
      `clientErrorReporter.addBreadcrumb`, and one `onDeliveryFailure` sink that
      calls `reportMessage('Client log delivery failed', 'warn', { endpoint })`.
- [x] 4.3 Export `reportFailure(message, error, context?)` from the same module.
      It SHALL call `clientLogger.error` and then
      `clientErrorReporter.reportError`.
- [x] 4.4 Replace the two `clientLogger.error` calls of
      `apps/pentix-web/src/main.tsx` with `reportFailure`, and keep the two
      messages, the start record, and the `pagehide` flush.
- [x] 4.5 In `apps/pentix-web/src/games/pentix/useGameEventLog.ts`, call
      `clientErrorReporter.setPhase(next.phase)` when the phase of the state
      changes.

## 5. Tests in `tests/pentix-web.test.mjs`

- [x] 5.1 Add one `stubSentryClient()` helper that records every tag, extra,
      message, error, and breadcrumb call.
- [x] 5.2 Test the enabled reporter of a non-empty DSN, the disabled reporter of
      an empty DSN, and the swallowed client throw.
- [x] 5.3 Test the three page tags, the `extra` context, the `warning` severity
      of a `warn` message, and the `phase` tag after `setPhase`.
- [x] 5.4 Test the string reason and the error-like object of `reportError`.
- [x] 5.5 Test the breadcrumb of an `info` record, its `data`, and the `error`
      level of an error record.
- [x] 5.6 Test the empty values of `configuredSentryDsn()` and
      `configuredSentryEnvironment()`.
- [x] 5.7 Test the logger sink on four cases. The first failed flush calls it
      once, and a second flush calls it no more. A successful flush calls it
      never, and a throwing sink keeps `flush()` resolved.
- [x] 5.8 Run `npm run test:web` and confirm that every earlier browser test
      still passes.

## 6. Documentation and validation

- [x] 6.1 Update the Logging section of `README.md` with the Sentry reporter,
      the breadcrumb sink, the two build values, and the disabled default.
- [x] 6.2 Update the Logging section of `docs/foundation.md` with the reporter
      contract, the tag set, the breadcrumb map, and the delivery-failure sink.
- [x] 6.3 Add the `Error reporter`, `Sentry event`, and `Breadcrumb` entries to
      `GLOSSARY.md`, each with its code name and the words to avoid.
- [x] 6.4 Run `openspec validate add-client-sentry --type change --strict` and
      fix every finding.
- [x] 6.5 Run `python .cline/skills/asd-ste100/scripts/ste-lint.py` on the two
      changed specs, `README.md`, `docs/foundation.md`, and `GLOSSARY.md` with
      `--baseline` from the current count, and fix every new violation.
- [x] 6.6 Run `npm run build`, `npm test`, and `npm run lint`, and fix every
      failure.
- [x] 6.7 Build the page with a temporary `VITE_PENTIX_SENTRY_DSN` value. Confirm
      that `enabled` is `true` and that a page load sends no event. Confirm that
      one uncaught error sends one store request in the network panel.
