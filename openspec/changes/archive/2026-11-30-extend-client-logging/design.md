## Context

`apps/pentix-web/src/logging/logger.ts` filters levels with a local `LEVEL_RANK`
map and writes each console line with its own `append` function.
`apps/pentix-web/src/main.tsx` builds the one logger and writes three records:
the start record, the global error record, and the unhandled rejection record.
No game module writes a record. The browser app plays a local session, so its
only server request is the `POST /v1/client-logs` batch.

`createPentixApp` writes one `HTTP request` record per request from
`logRequests`. The record carries `method`, `path`, `statusCode`, and
`durationMs`. `POST /v1/client-logs` validates the body with `LogRecordSchema`,
and `ClientLogService.write` maps each record onto the client sink with the
`source` and `clientTime` fields. Nothing ties a client line to the request
record of its batch.

Four facts shape this design:

- `packages/pentix-core` compiles without the DOM library. One correlation
  module in it holds the header name and the accept rule only, because both
  runtimes read the same contract.
- `loglevel` `1.9.2` is `1.4` KB minified and gzipped, has no dependencies, and
  ships its own type declarations. Its filter replaces each method below the
  level with `noop`, so a custom `methodFactory` sees only enabled calls.
- `apps/pentix-web` is a single document, so one logger instance belongs to one
  page. `loglevel.getLogger(name)` caches a logger by name, so a second instance
  in one process would share the first one.
- The repository tests with `node:test` through `npm test`. The schema context
  line that names Vitest and Playwright is stale, so this design follows the
  existing suites.

## Goals / Non-Goals

**Goals:**

- One level filter and one console dispatch from `loglevel`, with the current
  `ILogger` and `BrowserLogger` call forms unchanged.
- One correlation id per browser logger. Every batch carries it in
  `X-Correlation-ID`, and the server echoes it on every response.
- One `correlationId` key on every server record, so a client line and its
  batch request record join on one value.
- Records at the game phase changes, the game-over result, and the settings
  changes. Records also cover the level changes, the statistics popup, the demo
  board finish, and the demo board swap.
- One seam for `Sentry`: an `onRecord` sink and the exposed correlation id.
- A compatibility pair: an old client batch without the header still answers
  `202`, and an old server ignores the header.

**Non-Goals:**

- Installing `Sentry` or any error-reporting SDK in this change.
- A client-wide request wrapper with one id per request. The batch is the only
  client request today.
- A correlation id inside each browser record body. The batch header is the one
  source, and the server writes the value.
- `ILogger` changes, such as a child logger or a bound context.
- A rate limit, a quota, or an authenticated client id on the log route.
- A record per tick, per action, or per animation frame.

## Decisions

### 1. `loglevel` owns the level filter and the console dispatch

`apps/pentix-web/src/logging/logger.ts` builds one named `loglevel` instance per
`createBrowserLogger` call:

```ts
import log from 'loglevel'

const levelLogger = log.getLogger(`pentix-web-${nextLoggerIndex()}`)

levelLogger.methodFactory = (methodName) => {
  if (!isBrowserConsoleMethod(methodName)) {
    return () => {}
  }

  return (...args: unknown[]) => {
    consoleTarget[methodName](...args)
    appendCall(methodName, args)
  }
}
levelLogger.setLevel(level, false)
```

Three facts of the package drive that code:

- `replaceLoggingMethods` assigns `noop` to each method below the level and
  calls `methodFactory` only for the methods at or above it. The factory
  therefore never filters, and the level map in `logger.ts` goes away.
- `setLevel(level, false)` passes `false` for the persist option. Without it,
  `loglevel` writes the level to `localStorage`, and a later value would
  override the build value.
- `getLogger(name)` returns the cached logger of that name. One unique name per
  instance keeps two loggers in one process apart, which a test needs.

`BrowserLogger` keeps the `debug`, `info`, `warn`, and `error` methods of
`ILogger`. Each method forwards its arguments unchanged:
`error(message, error, context)` forwards three values, and the other levels
forward `(message, context)`. The factory forwards the same values to the
console and reads the record fields by position. The console line of an error
now shows the message, the error, and the context, where the earlier `append`
showed only the context when it existed.

Rejected alternatives:

- **The `loglevel` root logger.** One instance serves the whole page, so a
  second `createBrowserLogger` call would bind its own factory over the first.
- **`pino/browser`.** The browser build keeps Pino's line form and adds a
  transport shape, and it does not remove the level code.
- **`winston`.** It targets Node.js first, and its bundle is much larger than
  the need.
- **The local level map with a hand-written console call.** That is the current
  code. It repeats a maintained package with less coverage of a missing console
  method.
- **A `loglevel` plugin.** `methodFactory` is the documented extension point,
  and one local factory file is smaller than a plugin package.

### 2. One correlation id in `pentix-core`, one accept rule

`packages/pentix-core/src/correlation.ts` holds the shared contract:

```ts
export const CORRELATION_ID_HEADER = 'x-correlation-id'
export const CORRELATION_ID_MAX_LENGTH = 64
export const CORRELATION_ID_PATTERN = /^[A-Za-z0-9._-]+$/u

export function normalizeCorrelationId(
  value: string | undefined,
): string | undefined
```

`normalizeCorrelationId` trims the value, compares the length with `1` and
`64`, matches the pattern, and returns the value or `undefined`. The pattern
excludes whitespace, a newline, and a colon, so a header value cannot split a
log line or reach a second header.

Rejected alternatives:

- **A UUIDv7 requirement.** A proxy or a later `Sentry` trace value can use a
  different form, and the id is not stored.
- **An unrestricted string.** A newline would break a JSON line reader, and a
  long value would fill the context.
- **A header rule in each runtime.** The server and the browser must agree on
  the name and the rule, so the module sits in `pentix-core`.

### 3. The browser generates one id per logger and sends it with every batch

`createBrowserLogger` takes an optional `correlationId`. Without it, the logger
calls `crypto.randomUUID()` and falls back to `<base36 millis>-<random>` when the
function is absent, as `defaultCreateId` in `Game.tsx` does today. The id stays
in memory for the page life.

`ClientLogSendRequest` gains `correlationId`, and the default `fetchSend` sets
the `X-Correlation-ID` header beside `content-type`:

```ts
headers: {
  'content-type': 'application/json',
  [CORRELATION_ID_HEADER]: request.correlationId,
}
```

`BrowserLogger` exposes the value as `readonly correlationId: string`.

Rejected alternatives:

- **A stored id in `sessionStorage`.** Private mode throws on access, and one
  page of play needs no continuity across a reload.
- **The `uuid` package in the browser bundle.** It adds a dependency for one
  call, and the platform function covers the need.

### 4. The record stays header-free, and the server writes the id

A browser record keeps the `time`, `level`, `message`, `context`, and `error`
form, so the batch schema and the record schema do not change. The server writes
the header value into each sink record:

```ts
write(records: readonly LogRecord[], correlationId?: string): number
```

`ClientLogService` spreads `correlationId` after the record context, so the
server value wins over a client context key with the same name. One key has one
source, and the client file line carries the value.

`BrowserLogger` also takes an optional `onRecord(record)` sink. The logger calls
it after it appends a kept record, inside a `try` block, so a sink cannot turn a
log call into a throw. `Sentry` adds its breadcrumb and its event tag through
that seam in the next change, and it reads the id from `logger.correlationId`.

Rejected alternatives:

- **`correlationId` in every browser record context.** The value would travel
  twice on one batch, and a client value could disagree with its header.
- **A second logger interface for a second sink.** `ILogger` stays one
  contract, and the option keeps the sink local to one logger.

### 5. One server middleware reads, generates, and echoes the id

`createPentixApp` registers one middleware before the routes, and it stores the
effective id on the context:

```ts
app.use('*', correlateRequests())
app.use('*', logRequests(logger))
```

`correlateRequests` runs these steps:

1. It reads `c.req.header(CORRELATION_ID_HEADER)` and normalizes the value.
2. It uses the value, or `v7()` from `uuid` when the value is absent or invalid.
3. It writes `c.header('X-Correlation-ID', correlationId)` and
   `c.set('correlationId', correlationId)`.

The header write happens before `next()`, so a `404` answer, a `400` answer, and
a `500` answer carry the value. `logRequests` reads `c.get('correlationId')` for
its record, and `app.onError` reads it for the unhandled error record. Hono
merges the prepared context headers into the response that `writeJson` builds.

The app type gains one variable:
`OpenAPIHono<{ Variables: { correlationId: string } }>`. A route declaration
stays env-independent, so `buildPentixRoutes` needs no change.

A bad header fails no request. The server ignores the value and answers with its
own id, which the response header returns to the caller.

Rejected alternatives:

- **One middleware that generates the id after `next()`.** A thrown handler
  skips that code, so the `500` answer would lose the header and the record.
- **A write to `c.req.raw.headers`.** The headers object can be immutable, and
  the write would hide the generated value from a reader.
- **A required header.** A `curl` call or a probe without the header would fail,
  and the route has no authentication.

The batch path carries the id from the page to both files:

```mermaid
sequenceDiagram
  participant Page as BrowserLogger
  participant Level as loglevel instance
  participant Server as POST /v1/client-logs
  participant MW as correlateRequests
  participant Sink as ClientLogService

  Page->>Level: info('Game over', context)
  Level->>Level: level filter keeps the call
  Level-->>Page: console line and buffered record
  Page->>Server: batch, X-Correlation-ID
  Server->>MW: read or generate the id
  MW->>MW: echo the header and store the id
  Server->>Sink: write(records, correlationId)
  Sink-->>Server: one client file line per record
  MW-->>Page: 202 acceptedRecordCount and the echoed id
  MW->>MW: one HTTP request record with correlationId
```

### 6. The client records come from a pure event table

`apps/pentix-web/src/engine/logEvents.ts` holds two pure functions, so a test
covers the rules without a DOM:

```ts
export interface GameLogEvent {
  readonly level: LogLevel
  readonly message: string
  readonly context: LogContext
}

export function describeGameEvent(
  previous: GameState,
  next: GameState,
): GameLogEvent | undefined

export function describeDemoBoardEvent(
  previous: DemoBoardState,
  next: DemoBoardState,
): GameLogEvent | undefined
```

The game table:

| Change | Level | Message | Context |
| --- | --- | --- | --- |
| `demo` to `playing` | `info` | `Game started` | `level` |
| `game-over` to `playing` | `info` | `Game restarted` | `level` |
| `playing` to `paused` | `info` | `Game paused` | `level`, `score` |
| `paused` to `playing` | `info` | `Game resumed` | `level`, `score` |
| `playing` or `paused` to `game-over` | `info` | `Game over` | `score`, `level`, `clearedLineCount`, `blockCount` |
| any phase to `demo` | `info` | `Demo started` | `engineId` |
| `demo` to `demo-over` | `info` | `Demo finished` | `engineId`, `demoBoardCount` |
| `demo-over` to `demo` | `info` | `Demo restarted` | `engineId` |
| `settings.rotateDirection` | `info` | `Rotation direction changed` | `rotateDirection` |
| `settings.showNextPiece` | `info` | `Next piece display changed` | `showNextPiece` |
| `settings.startingLevel` | `info` | `Starting level changed` | `level` |
| `session.statistics.level` | `debug` | `Level changed` | `level` |

A demo board table holds one row: a status change from `active` to `game-over`
writes `Demo board finished` at `info` with `boardId`, `engineId`, `score`,
`level`, and `clearedLineCount`.

One order decides a tie. A phase change wins over a settings change, and a
settings change wins over a level change, so one state change writes one record.

`apps/pentix-web/src/games/pentix/useGameEventLog.ts` keeps the previous state in
a ref and calls the logger in an effect:

```mermaid
sequenceDiagram
  participant React as Game component
  participant Hook as useGameEventLog
  participant Events as engine/logEvents.ts
  participant Logger as BrowserLogger

  React->>Hook: new state after a dispatch
  Hook->>Events: describeGameEvent(previous, next)
  Events-->>Hook: one event or nothing
  Hook->>Logger: info or debug with the event context
  Hook->>Hook: store the new state in the ref
```

`Game.tsx` calls `useGameEventLog`. `DemoBoard.tsx` calls the same hook for its
board and writes `Demo boards swapped` at `info` with `boardId` and `engineId`
from its double-click handler. The statistics popup writes `Statistics opened`
and `Statistics closed` at `debug` with `phase`.

Rejected alternatives:

- **A record inside the reducer.** React runs a reducer twice in development
  under StrictMode, so a record would double, and a side effect in a reducer
  breaks its purity.
- **A record per tick, per move, or per frame.** One page would fill the client
  file, and the batch limits would drop the useful records.
- **A record in each component branch.** The phase rules would repeat in the
  overlay, the controls, and the keyboard hook.

### 7. One module singleton for the page

`apps/pentix-web/src/logging/clientLogger.ts` builds the one logger and exports
it:

```ts
export const clientLogger = createBrowserLogger({
  endpoint: clientLogEndpoint(configuredClientLogOrigin()),
})
```

`main.tsx` imports it, and the hooks and the components import it. One document
has one logger, so the singleton is the correct scope here. The server keeps its
injected logger, because one process can host more than one server.

Rejected alternatives:

- **A logger prop through `App`, `Game`, `DemoBoard`, and each hook.** It adds
  one parameter to five components for one value.
- **A React context.** It adds a provider and a hook for one value that never
  changes.

### 8. The level source stays the build mode

The logger keeps `import.meta.env.DEV` as its default level, `debug` in a
development build and `info` in a production build. This change adds no `VITE_`
level key, because the server owns the durable level and the client level
follows the build.

## Risks / Trade-offs

- **The `loglevel` name cache keeps one entry per logger instance** → One page
  adds one entry, and the test suite adds a few. The set stays bounded by the
  number of loggers a process builds.
- **The custom factory wraps the console call, so a console line points at
  `logger.ts`** → The current `append` already wraps the call, so the origin
  does not change. The record keeps the message and the data a reader needs.
- **A persisted `loglevel` level could override the build value** →
  `setLevel(level, false)` sets the instance level and skips `localStorage`.
- **A client controls the header value** → The accept rule bounds it to `64`
  characters of `[A-Za-z0-9._-]`, and it lands in one context key. The route
  still holds no identity.
- **The response header travels on every answer** → It carries no secret, so a
  proxy or a cache can store it without harm.
- **The generator can throw in a locked-down browser** → The generator falls
  back to a millis and random form, and the logger keeps its no-throw rule.
- **The `onRecord` sink runs on the main thread** → A test sink and a future
  `Sentry` sink must stay cheap. The logger swallows a sink throw, so a caller
  never sees a failure.
- **A request without the header gets a generated id** → The record and the
  header carry one value, and a reader joins them.
- **The console line of an error changes shape** → It shows the message, the
  error, and the context instead of one detail. A stub console test asserts the
  new shape.
- **A reload starts a new correlation id** → The id covers one page session. A
  later change can persist it if `Sentry` needs a longer window.

## Migration Plan

1. Add `packages/pentix-core/src/correlation.ts` with the header name, the
   maximum length, the pattern, and `normalizeCorrelationId`. Export them from
   `src/index.ts`.
2. Install `loglevel` `1.9.2` and replace the level rank and the console call in
   `apps/pentix-web/src/logging/logger.ts` with one named instance. Keep the
   `ILogger` and `BrowserLogger` contracts.
3. Add `correlationId` and `onRecord` to the browser logger options, expose
   `correlationId`, and send the header in the default `send` function.
4. Add `apps/pentix-web/src/logging/clientLogger.ts`, and point `main.tsx` at
   it.
5. Add `correlateRequests` in `apps/pentix-server/src/app.ts`, store the id,
   and add `correlationId` to the request record and the unhandled error record.
6. Pass the id from the client log route to `ClientLogService.write`, and write
   it into each sink record.
7. Declare the `x-correlation-id` header on the client log route and name
   correlation ids in the document description.
8. Add `apps/pentix-web/src/engine/logEvents.ts`, the `useGameEventLog` hook,
   and the call sites in `Game.tsx`, `DemoBoard.tsx`, and the statistics popup.
9. Add the tests in `tests/pentix-core.test.mjs`, `tests/pentix-server.test.mjs`,
   and `tests/pentix-web.test.mjs`.
10. Update `README.md`, `docs/foundation.md`, and `GLOSSARY.md`.
11. Run `npm run build`, `npm test`, `npm run lint`, and the STE linter on every
    changed spec and document.

A rollback restores the earlier `logger.ts`, removes the correlation middleware,
and starts the previous build. No stored row, no settings key, and no route body
changes, so the data file keeps its shape.

## Open Questions

- Should the client persist its correlation id across a reload, so a `Sentry`
  session keeps one value?
- Should the OpenAPI document declare the `X-Correlation-ID` response header on
  each operation, or keep it in the document description only?
- Should a later change add a per-page quota to the client log route? The batch
  caps bound one request only.
- Should `ILogger` gain a `child(context)` method once `Sentry` needs a bound
  trace tag?
