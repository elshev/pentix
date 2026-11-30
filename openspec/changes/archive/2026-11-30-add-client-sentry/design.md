## Context

`apps/pentix-web/src/logging/logger.ts` writes one console line and one buffered
record per call. It posts a batch to `POST /v1/client-logs`, and the server
writes each record into the client log file. `apps/pentix-web/src/logging/clientLogger.ts`
holds the one page logger, and its `onRecord` comment already reserves that seam
for `Sentry`. `apps/pentix-web/src/main.tsx` writes the start record and the two
global error records.

The records hold a message, a level, a short context, and an error. The error
carries a name, a message, and a stack string. The server stores them as flat
file lines. An operator can read each line. Nothing groups a repeated failure,
carries the record sequence that led to it, or joins an event to a project view.
The client also plays a local session, so its only server request is the log
batch.

Five facts shape this design:

- `@micro-sentry/browser` `7.1.1` is about `2.27` KB minified and gzipped. It
  exports `BrowserMicroSentryClient` with `report(error)`, `captureMessage`,
  `setTag`, `setTags`, `setExtra`, `setExtras`, `addBreadcrumb`, and
  `setBreadcrumbs`. Its options are `dsn`, `environment`, `release`, `plugins`,
  `beforeSend`, `beforeBreadcrumb`, `ignoreErrors`, `blacklistUrls`, and
  `maxBreadcrumbs`.
- The package attaches no global listener. The page keeps its own `error` and
  `unhandledrejection` listeners, and those listeners call the reporter.
- The core client holds no transport option. It posts with `XMLHttpRequest` to
  `<dsn origin>/api/<project>/store/` with one `X-Sentry-Auth` header. `send`
  returns without a request when the DSN is absent, so an empty DSN is a safe
  off switch. The constructor reads `window` for the request URL, so a Node test
  must not build the real client.
- The browser logger keeps the raw caught value at the call site. A `LogRecord`
  holds only the `{ name, message, stack }` form of that value.
- `npm test` runs `tests/pentix-web.test.mjs` through `node:test` and
  `--experimental-strip-types`. The suite imports `logger.ts` and `logEvents.ts`
  and holds no DOM. ESLint forbids every native date call outside
  `packages/pentix-core/src/datetime.ts`.

## Goals / Non-Goals

**Goals:**

- One `ClientErrorReporter` contract and one micro-sentry implementation, with
  a stub client seam that a Node test uses.
- One event per user-side failure, with the page correlation id, the page URL,
  the app name, and the game phase.
- One breadcrumb per kept log record, so an event carries the record sequence.
- One enabled switch: an empty `VITE_PENTIX_SENTRY_DSN` value builds no client
  and sends no event.
- One report of a lost log batch, because that loss leaves no server trace.
- No change to a log record shape, a server route, a stored row, or a settings
  key.

**Non-Goals:**

- A Sentry integration in `PentixServer`. The server keeps its Pino files.
- A user identity, a release value, or a source map upload. The page has no
  login and no build stamp today.
- A Sentry event per tick, per action, or per animation frame.
- A Sentry event per `info` or `debug` record. A record stays a breadcrumb.
- A `beforeSend` filter, an `ignoreErrors` pattern, or a sampling rate. The page
  reports a few failures, so a filter would hide them.
- A retry, a queue, or an offline buffer for an event. micro-sentry sends once.


## Decisions

### 1. One local reporter contract over `@micro-sentry/browser`

`apps/pentix-web/src/logging/sentry.ts` holds a small contract and one factory:

```ts
export interface SentryEventClient {
  setTags(tags: Record<string, string>): unknown
  setTag(key: string, value: string): unknown
  setExtras(extras: Record<string, unknown>): unknown
  captureMessage(message: string, level?: string): void
  report(error: Error): void
  addBreadcrumb(breadcrumb: {
    category?: string
    level?: string
    message?: string
    data?: Record<string, unknown>
  }): void
}

export interface ClientErrorReporter {
  readonly enabled: boolean
  reportError(error: unknown, context?: LogContext): void
  reportMessage(message: string, level: LogLevel, context?: LogContext): void
  addBreadcrumb(record: LogRecord): void
  setPhase(phase: string): void
}
```

The factory takes `dsn`, `environment`, `correlationId`, `pageUrl`, and an
optional `client`. It builds one `BrowserMicroSentryClient` only when `dsn` is
not empty and no `client` arrives. A `BrowserMicroSentryClient` value is
assignable to `SentryEventClient`: TypeScript checks method parameters
bivariantly, so its `Severity` parameter accepts the `string` value that the
local contract passes.

Every reporter call runs inside one `try` block. micro-sentry catches nothing,
and a page must keep playing after a failed report.

Rejected alternatives:

- **`@sentry/browser`.** It is about `85` KB minified and gzipped and needs a
  bigger option set. The page needs a few events, not tracing, a replay, or a
  session.
- **A hand-written `fetch` to the store endpoint.** It repeats the DSN parse,
  the auth header, the stack walk, and the breadcrumb trim of the package.
- **The Angular wrapper `@micro-sentry/angular`.** The app is React, and the
  wrapper adds no client behavior.
- **No reporter contract.** A direct `BrowserMicroSentryClient` call in
  `main.tsx` cannot run in a Node test, because the constructor reads `window`.

### 2. An empty DSN is the off switch

`configuredSentryDsn()` reads `VITE_PENTIX_SENTRY_DSN` at call time. An absent
value returns an empty string, and the factory then builds no client. The
reporter keeps `enabled` `false`, and each call returns at once.

That rule covers four cases with one fact:

- A development build without a project sends nothing.
- A Node test without Vite sends nothing.
- A shipped build without the value keeps its current behavior.
- An operator disables reporting with one environment change and a rebuild,
  without a code revert.

`configuredSentryEnvironment()` reads `VITE_PENTIX_SENTRY_ENVIRONMENT`. An empty
value passes no `environment` option, so Sentry shows the default environment
instead of an empty group. The two readers sit beside `endpoint.ts`, which reads
`VITE_PENTIX_SERVER_ORIGIN` in the same guarded way, so a test runs without
Vite.

### 3. Fixed page tags, and the context in `extra`

The factory sets three tags once: `correlationId` from the logger, `app` with
the value `pentix-web`, and `url` from `pageUrl`.

`url` comes from `globalThis.location?.href` and falls back to an empty string.
The value stays a tag, because the store endpoint of the day is one document.

`reportError` and `reportMessage` write the report context into `extra` with one
`setExtras` call. micro-sentry merges a single `extra` key and never removes one,
so a per-key call would attach the context of an earlier report to a later
event. One `setExtras` call replaces the whole set, and an event then carries
only its own context.

`setPhase` writes the `phase` tag. `useGameEventLog` calls it when the phase of
the game state changes, so every later event names the last known phase. The tag
survives a later report, because a phase value is the state at the report
instant. micro-sentry holds no way to unset a tag.

Rejected alternatives:

- **The context as tags.** Sentry bounds a tag value and groups events by tag,
  and a score or a line count would then split the grouping.
- **`withScope(fn)` per report.** It clones the client and then clears the
  breadcrumb list of the parent, so the next event would carry no breadcrumb.
- **A `phase` value in `extra` only.** The two global listeners hold no game
  state, and a tag is the one value that the whole page shares.

### 4. A record is a breadcrumb, and only a failure is an event

`clientLogger.ts` passes one `onRecord` sink to `createBrowserLogger`. The sink
calls `reportError.addBreadcrumb`, and the method maps the record onto one
breadcrumb:

| Field | Value |
| --- | --- |
| `category` | `log` |
| `message` | the record message |
| `level` | `debug`, `info`, `warning`, or `error` from the record level |
| `data` | the record context plus `time` with the record `time` |

The page writes about `20` records per game, and a game lasts minutes. An event
per record would flood the project and split one failure across many groups. A
breadcrumb gives the failure the sequence, and the `onRecord` seam already
exists for this job. The logger catches a sink throw, so a failed breadcrumb
cannot reach a game call.

Rejected alternatives:

- **One event per `info` and `warn` record.** It turns a working log into
  billable events and hides the real failures.
- **One event per `warn` record.** A failed batch and a rejected key press both
  write `warn`, and only the first is a fault.
- **A direct `addBreadcrumb` call in each game module.** It repeats the level
  map at each site and misses the records that the logger writes from a hook.

### 5. `reportFailure` writes the record and the event together

`clientLogger.ts` exports `reportFailure(message, error, context?)`:

```ts
export function reportFailure(
  message: string,
  error: unknown,
  context?: LogContext,
): void {
  clientLogger.error(message, error, context)
  clientErrorReporter.reportError(error, context)
}
```

The call site still holds the caught value, so the event keeps the original
stack and the log record keeps its current form. `main.tsx` calls the function
from both listeners and keeps its two messages.

A Sentry event built from a `LogRecord` would rebuild an `Error` from the
`{ name, message, stack }` form. That rebuild loses the original instance and
its properties, and it moves the stack text into a fresh field.

`useGameEventLog` keeps writing its `GameLogEvent` values through the logger,
because every event row is `info` or `debug`. A later `error` row calls
`reportFailure` instead.

### 6. The logger gains one delivery-failure sink

`BrowserLoggerOptions` gains `onDeliveryFailure?: (reason: unknown) => void`.
`warnDelivery()` already runs once per logger instance, because
`deliveryWarned` guards it. That function now calls the sink after the console
warning, inside a `try` block. The reason is `false` for a rejected batch, or
the caught value for a thrown send.

The page reporter then writes one `Client log delivery failed` event at `warn`
with the endpoint. That event closes the one blind spot of the log design. When
`PentixServer` is down, the logger drops the batch, and no server file holds a
trace. Sentry is a second host, so the event still leaves the page.

Rejected alternatives:

- **A second warning per record.** The logger warns once for the whole life, and
  a per-record warning would flood the console of a long outage.
- **A retry queue in the logger.** It adds a timer, a buffer, and an ordering
  rule to a path that a page must never block.
- **A `console.error` in the catch.** The console is not durable, and the page
  already shows one warning.

### 7. One page module builds the logger, the reporter, and the failure call

`clientLogger.ts` keeps the `clientLogger` value and adds one
`clientErrorReporter` value. The logger factory receives the two sinks as
closures, and those closures read `clientErrorReporter` only when a record or a
failure arrives, after both values exist. Node and Vite both evaluate the module
once, so the order holds.

The alternative is a separate module that imports the logger and the reporter.
That module would need a third file for eight lines, and it would move the page
wiring away from the page logger.

### 8. The failure path

```text
window error / unhandledrejection
  -> reportFailure(message, error, context)
     -> clientLogger.error(message, error, context)
        -> console line
        -> buffer -> POST /v1/client-logs -> client log file
        -> onRecord -> clientErrorReporter.addBreadcrumb(record)
     -> clientErrorReporter.reportError(error, context)
        -> setExtras(context)
        -> BrowserMicroSentryClient.report(error)
           -> tags: correlationId, app, url, phase
           -> breadcrumbs: the kept records
           -> XMLHttpRequest POST <dsn origin>/api/<project>/store/
```

## Risks / Trade-offs

- **A third-party host receives page data.** → The page sends an event only when
  the build holds a DSN. No event carries a user name, an email, or a stored
  value, and every event carries a random page id.
- **The store request is not `keepalive`.** → An event that fires during
  `pagehide` can be lost. The log batch keeps `keepalive`, and the failure path
  also writes that record. The page accepts the loss of the last event.
- **One delivery event per page life.** → A long `PentixServer` outage hides
  the later drops. The logger already warns once, so this change keeps one fact
  rather than a count. A count needs new state and a new flush rule.
- **A cross-origin preflight.** → micro-sentry sends the custom `X-Sentry-Auth`
  header, so the browser runs a preflight `OPTIONS` against the Sentry host.
  Sentry answers it for a project DSN. A self-hosted Sentry needs one setting.
  The page has no Content Security Policy today. A later policy needs the store
  origin in `connect-src`.
- **`extra` replaces the earlier context.** → An event carries only its own
  report context. The breadcrumbs hold the sequence, and the log file holds
  every record.
- **The phase tag can be stale.** → A failure that fires after the last phase
  change names an earlier phase. The value is still the last known phase, and
  the `url` and `correlationId` tags stay exact.
- **The package is two years old.** → The page uses a small surface, and the
  `ClientErrorReporter` contract keeps `@micro-sentry/browser` in one file. A
  later move to `@sentry/browser` changes that file and the dependency.
- **A Sentry failure is silent.** → The reporter swallows every client error,
  because a report must not break a game. A broken DSN then shows no event and
  no page error. The log file of the server still holds every record.

## Migration Plan

1. `npm install @micro-sentry/browser@7.1.1` and run `npm run build:web` to
   check the resolution and the type declarations.
2. Ship the code without a DSN. A build without the value reports nothing, and
   the page behaves as it does today.
3. Set `VITE_PENTIX_SENTRY_DSN` and `VITE_PENTIX_SENTRY_ENVIRONMENT` for the
   build of the target environment, and rebuild the page.
4. Open one page and check one event in the Sentry project. Compare its
   `correlationId` tag with the newest `-client.log` lines.
5. To roll back, clear the DSN and rebuild. To remove the code, follow the
   rollback plan of the proposal.

No server deploy, no data migration, and no settings change is part of this
plan.

## Open Questions

- Which Sentry project and which DSN value does the operations owner provide for
  the hosted page?
- Does the target Sentry host allow the page origin in the store preflight? A
  self-hosted instance may need one setting.
- Should a later change add a release value from the build? It would need a
  build stamp that the page does not have today.

