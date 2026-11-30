## Context

`apps/pentix-server/src/main.ts` reports its six startup lines with `console.log`, and
`apps/pentix-server/src/app.ts` reports an unexpected error with `console.error`.
Both writes reach the terminal only, so no line survives a restart, and the
`catch` in `main.ts` prints an error that no file keeps. `apps/pentix-web`
imports nothing from the server, plays a local session, and writes no record.

Four facts shape this design:

- Two runtimes need the same call form. The server runs TypeScript on Node.js
  with `lib: ["ES2023"]`, and the browser runs TypeScript with the DOM library.
  `packages/pentix-core` compiles without the DOM library, so the shared module
  holds types and pure functions only.
- The server already has one composition root. `createPentixServer` builds the
  storage, the high-score service, the lifecycle, the demo-run service, and the
  Hono app from `PentixServerContext`. `main.ts` is the only module that builds a
  durable store, so it is the only module that builds a durable sink.
- The browser client trusts nothing from the network and sends nothing today.
  A new client route receives records from an unauthenticated page, so it needs
  bounds before it writes a file.
- `apps/pentix-server/settings.json` is the only app settings source. Its loader
  rejects an unknown key and requires its known keys, so a new required key
  would break an existing settings file at startup.

## Goals / Non-Goals

**Goals:**

- One `ILogger` contract that the server and the browser client both implement.
- One server logger on Pino that writes the same JSON line to standard output
  and to a stamped server file in `logDirectory`.
- One client sink that writes a validated browser batch to a stamped client file.
- Records at the startup, the request, the lifecycle, the demo-run, the
  high-score, the storage, and the browser start and error points.
- A logger that never throws into a request handler or a browser event.
- A settings file that keeps its earlier meaning when it holds no `logDirectory`
  key.
- One new file per server start, a new file at a size cap, and a folder that
  keeps a fixed number of files.

**Non-Goals:**

- Compression, archiving, or shipping of a retired file.
- A settings key for the size cap or the file count. Both are factory options
  with a default, and a later change can expose them.
- A database or a cloud sink. `ILogger` and the two file factories are the seam
  for one.
- Authentication, a rate limit, or a quota per client. The body cap and the
  record caps bound one request, not one page.
- A log viewer, a search endpoint, or a level change at runtime.
- A change to a gameplay record, a stored row, or an API body of an existing
  route.
- A child logger, a bound context, or a trace id. The `context` argument carries
  the fields of one record.

## Decisions

### 1. `ILogger` lives in `pentix-core`, with a `Record<string, unknown>` context

```ts
export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export type LogContext = Readonly<Record<string, unknown>>

export interface ILogger {
  debug(message: string, context?: LogContext): void
  info(message: string, context?: LogContext): void
  warn(message: string, context?: LogContext): void
  error(message: string, error?: unknown, context?: LogContext): void
}
```

`Record<string, unknown>` replaces the `Record<string, any>` of the request.
`any` disables every guard on the value, and the ESLint configuration already
rejects an explicit `any` through `typescript-eslint`. A caller that holds a
concrete object still passes it, because a wider value fits `unknown`.

`error` accepts `unknown` rather than `Error` for the same reason. A `catch`
binding is `unknown` under `strict`, so an `Error` parameter would force a cast
or a branch at every catch site. The adapter narrows the value once.

The four methods return `void`. A caller cannot await a record, and an
implementation SHALL NOT throw. The Pino adapter catches a sink failure and
writes one `console.warn`, because a logger that throws would turn a handled
error into an unhandled one.

Rejected alternatives:

- **One `log(level, message, context)` method.** Every call site would spell the
  level as a string, and a typo would compile.
- **A class instead of an interface.** Node and the browser would share one
  implementation detail, and a test could not pass a plain object.
- **`error(message, context)` with the error inside the context.** Pino could
  not serialize the stack with its `err` serializer, and every call site would
  wrap the error by hand.

### 2. Pino writes the server line, with `message` and a string `level`

`apps/pentix-server/src/logging.ts` exposes
`createPinoLogger({ service, logDirectory, fileName, level, writeToStdout,
clock, maxFileBytes, maxFileCount })` and returns `ILogger`. The factory calls
`mkdirSync(logDirectory, { recursive: true })`, builds one rotating sink for its
files, and adds `pino.destination(1)` when `writeToStdout` is true.
`pino.multistream` sends each line to both.

The Pino options keep the file line close to the contract:

```ts
pino(
  {
    level,
    base: { service },
    messageKey: 'message',
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label) => ({ level: label }) },
  },
  pino.multistream(targets),
)
```

The line then reads
`{"level":"info","time":"2026-11-30T10:00:00.000Z","service":"pentix-server","message":"HTTP request","context":{"statusCode":200}}`.
`messageKey` keeps the field name of the contract, and the level formatter
keeps the string of `LogLevel`. The default numeric level would be harder to
read and would not match the client record.

The factory merges the context under one `context` key. A flat merge would let a
context key collide with `level`, `time`, `service`, `message`, or `err`, and a
caller could not predict which value wins.

The rotating sink writes synchronously, so a record cannot sit in a buffer at
process exit. No shutdown path needs a flush call today. The cost is one
blocking write per record. The server defaults to `info`, so a request writes
one record and a demo run writes a few, and the volume stays low.

Rejected alternatives:

- **File rotation through `pino-roll`.** Its README keeps the base name as the
  active file. It names a rotated file `<base>.<date>.<count>.log`. The rotation
  stamp then sits after the base name, and a name sort stops ordering the files
  by creation instant.
- **The `pino-roll` retention limit.** Its `limit.count` covers only the files of
  the current process. The `removeOtherLogFiles` flag widens the count, and that
  flag also deletes a file the process did not create.
- **The `pino-roll` frequency.** With `daily` or `hourly`, it reuses the file of
  the current period, so a restart would append to the running file.
- **The `pino-roll` transport.** It runs in a worker thread and writes
  asynchronously. The process then needs a flush at exit, and the standard
  output needs a second target.
- **A custom JSON writer instead of Pino.** Pino already serializes an error,
  escapes a value, and writes a stream with one call, so a custom writer only
  adds a serialization bug.
- **`pino-pretty` on standard output.** It adds a development package and a
  transport thread. A pipe such as `node ... | npx pino-pretty` covers the same
  need outside the repository.

### 3. A stamped file per start, a size rotation, and a file-count retention

`createRotatingFileSink({ logDirectory, fileName, clock, maxFileBytes,
maxFileCount })` returns one object with `write(line)` and `close()`.

The sink computes a stamp from the clock in the `utc` zone and formats it as
`yyyyMMdd-HHmmss`. It names its first file `<stamp>-<fileName>`, so the server
file is `20261130-100000-server.log`. Every factory call opens a new file, even
when an earlier start used the same second. A name that exists gains a counter,
for example `20261130-100000-server-2.log`.

The sink counts the bytes of each line and starts a new stamped file when the
current file would pass `maxFileBytes`. The default is `10485760` bytes or
10 MiB. The stamp of the new file comes from the same clock, so a rotation in
one second also gains the counter.

`maxFileCount` defaults to `14`. On open and after a rotation, the sink lists
the directory. It keeps the files whose name matches `<stamp>-<fileName>` and
`<stamp>-<stem>-<n>.log`. It deletes the oldest names beyond the cap. A name
starts with the UTC stamp, so a name sort orders the files by creation instant.

Rejected alternatives:

- **Daily rotation only.** A busy day reaches a large file, and a restart-free
  week hides the growth.
- **An unbounded folder.** It turns a slow leak into a full disk, and the
  operator has no file count to plan for.
- **A suffix after the base name, as `pino-roll` writes it.** A sort would then
  group files by kind, and an operator could not read the newest file from a
  plain directory listing.

### 4. Two files, one per record origin

`main.ts` builds two loggers from one factory:

| Logger | `service` | File | Level source |
| --- | --- | --- | --- |
| Server logger | `pentix-server` | 20261130-100000-server.log | `PENTIX_LOG_LEVEL`, default `info` |
| Client sink | `pentix-web` | 20261130-100000-client.log | `PENTIX_LOG_LEVEL`, default `info` |

The two file names carry the stamp of the same start, so a pair of files belongs
to one run. One file per origin keeps a browser record out of the server record
stream. An operator can drop or rotate the client file without touching the
server history. The client sink also tags every record with `source: 'client'`
and the browser-supplied `time` as `clientTime`, so a file reader sees both
clocks.

Rejected alternative: one merged file. It is one path to configure, but a
browser page can fill it and bury a server failure.

### 5. The composition root injects the logger, and the default does nothing

`PentixServerContext` gains `logger?: ILogger` and `clientLogger?: ILogger`.
`createPentixServer` uses `createNoopLogger()` when a field is absent, which
keeps a test and an in-process caller silent. `main.ts` builds the two Pino
loggers and passes them. `ClientLogService` receives
`context.clientLogger ?? createNoopLogger()`, so a server without a client sink
still answers the route and writes nothing.

Rejected alternative: a module-level singleton logger. It hides the dependency,
makes a test's output order depend on another test, and blocks a second server
instance in one process.

### 6. One request middleware writes the request record

`createPentixApp` registers a middleware before the routes. It reads
`c.req.method` and `c.req.path` before `next()`, measures the elapsed time with
`performance.now()`, and writes one record after the response exists. The level
is `error` for `500` and above, `warn` for `400` to `499`, and `info` otherwise.

The handler and the route stay untouched, so a new route inherits the record.
The `onError` handler keeps its `{ message }` answer and adds
`logger.error('Unhandled request error', error, { method, path })`.

A failed validation answers `400` before a handler runs, and it still passes the
middleware, so the record covers it.

Rejected alternative: one record in each handler. It repeats the same code 15
times, and a new route can miss it.

### 7. The client buffer, the batch, and the delivery path

The browser logger keeps a bounded array. A call writes the console line and
appends one `LogRecord`. It flushes when the array reaches `batchSize` or when
`flushIntervalMs` elapses, whichever comes first.

```mermaid
sequenceDiagram
  participant Page as Browser logger
  participant Server as POST /v1/client-logs
  participant Route as Zod schema
  participant Sink as ClientLogService
  participant File as stamped client file

  Page->>Page: push record into the bounded buffer
  Page->>Server: flush at batchSize or interval
  Server->>Route: validate body
  alt body is valid
    Route->>Sink: write(records)
    Sink->>File: one Pino line per record
    Server-->>Page: 202 acceptedRecordCount
  else body is invalid
    Server-->>Page: 400 message
    Page->>Page: drop the batch, warn once
  end
```

The delivery is best effort. A failed `fetch`, a `404`, or a `400` drops the
batch and writes one console warning per logger instance, not one per record.
The logger never rethrows, so a page keeps playing when the server is down.

The endpoint origin comes from `VITE_PENTIX_SERVER_ORIGIN`. An empty value means
the page origin, which is the shipped behavior. `endpoint.ts` builds
`${origin}/v1/client-logs` once.

The buffer is not persisted. A reload loses the records that did not flush, and
`pagehide` triggers one last flush with `keepalive: true`.

Rejected alternatives:

- **`navigator.sendBeacon`.** It targets unload, but it sends one blob per record
  and bypasses the batch size, so the same records would need two paths.
- **`localStorage` persistence.** It adds a quota, a privacy surface, and a
  replay order that this change does not test.
- **One request per record.** It sends a request per event and gives the server
  no batch to bound.

### 8. The client route bounds one batch

`POST /v1/client-logs` accepts `{ records: LogRecord[] }` with these limits:

- at most 100 records,
- at most 2000 characters per message,
- at most 20 context keys per record and 1000 characters per context value,
- at most 8000 characters in one serialized error stack.

`LogRecordSchema` validates each record, and the route answers
`202 { acceptedRecordCount }`. A batch over a limit answers `400` with the
server's `{ message }` envelope, and the sink writes nothing. The existing 1 MiB
body cap runs first.

The route holds tag `Logs` and lives next to the other routes, so the OpenAPI
document lists it without another edit.

Rejected alternative: accept unvalidated JSON and pass it to Pino. A page could
then write an arbitrary structure into the file, and a reader could not trust a
record shape.

### 9. `logDirectory` is optional

`apps/pentix-server/src/settings.ts` gains `logDirectory`. The key is optional,
and its default is `path.resolve(settingsFolder, '../../logs')`, which is the
repository `logs` folder. The shipped settings file carries
`"logDirectory": "../../logs"` so the value is visible. `PENTIX_LOG_DIRECTORY`
overrides it, and a relative value resolves against the settings folder, as the
two earlier keys do.

An optional key keeps an existing settings file valid, and a required key would
fail the startup of every deployment that copies the file. The unknown-key rule
stays, so a typo still fails startup.

Rejected alternative: a required key. It is simpler in the loader, but it breaks
every existing file at once and the startup has no useful fallback.

## Risks / Trade-offs

- **The retention rule drops the oldest file** → `maxFileCount` keeps 14 files
  per kind, and a burst of starts or rotations deletes early history. The count
  is a factory option, and a later change can expose it.
- **A synchronous write blocks the event loop** → The default level is `info`,
  and a request writes one record. A demo run writes per run, not per tick.
- **An unauthenticated client route can fill the client log files** → The 1 MiB
  body cap and the per-batch limits bound one request. A rate limit and a quota
  are non-goals, so a hostile page can still send many batches.
- **A rotation can drop a line when the disk is full** → The sink writes one
  `console.warn` and keeps the process running, as the logger contract requires.
- **A browser record carries a browser clock** → The sink writes the
  browser-supplied `time` as `clientTime` and adds its own Pino `time`, so a
  reader sees both values.
- **A context value can hold a large object** → Pino serializes it, and the
  request body cap bounds a client record. A server call site controls its own
  context.
- **A logger that throws would break a handler** → Every adapter catches its
  sink failure and writes one `console.warn`.
- **The client loses a buffered record on a reload** → `pagehide` flushes once,
  and the loss window is one interval. The record path never blocks the game.
- **The settings file gains a key, so an older build rejects it** → The rollback
  plan restores the two-key file before the older build starts.
- **`pino` adds one runtime dependency** → It has no native build step, and it
  ships its own type declarations.

## Migration Plan

1. Add `packages/pentix-core/src/logging.ts` with `LogLevel`, `LogContext`,
   `ILogger`, `LogRecord`, `LogErrorRecord`, `createNoopLogger`, and
   `createMemoryLogger`. Export them from `src/index.ts`.
2. Install `pino` and add `apps/pentix-server/src/logging.ts` with
   `createRotatingFileSink`, `logFileStamp`, `createPinoLogger`, and the level
   reader.
3. Add the sink tests: one file per factory call, the stamp form, the size
   rotation, the counter on a repeated stamp, and the file-count retention.
4. Add `logDirectory` to `PentixServerSettings`, split `SETTING_KEYS` into the
   required keys and the optional keys, and add the default and the
   `PENTIX_LOG_DIRECTORY` override. Add the key to `settings.json`.
5. Add `apps/pentix-server/src/client-logs.ts` with `ClientLogService` and the
   record caps.
6. Add the request middleware, the error record, and the client-log route with
   `LogRecordSchema`, `ClientLogBatchSchema`, and `ClientLogReceiptSchema`.
7. Add `logger` and `clientLogger` to `PentixServerContext`, build both loggers
   in `main.ts`, and replace its `console.log` calls.
8. Add records to `PentixGameLifecycle` (`load`, `createUser`, `createGame`,
   `createSession`, and `persistAction` on game over), `DemoRunService` (run
   start, run end, run failure), `HighScoreService` (`submit` failure), and
   `createSqliteStorage` (open, schema version, close).
9. Add `apps/pentix-web/src/logging/endpoint.ts` and
   `apps/pentix-web/src/logging/logger.ts`, and wire the logger and the two
   global handlers in `main.tsx`.
10. Add the tests in `tests/pentix-core.test.mjs`, `tests/pentix-server.test.mjs`,
    and `tests/pentix-web.test.mjs`.
11. Update `README.md`, `docs/foundation.md`, and `GLOSSARY.md`.
12. Run `npm run build`, `npm test`, `npm run lint`, and the STE linter on every
    changed spec and document.

Rollback restores the two-key settings file, starts the previous build, and
optionally deletes `logs/`. No stored row changes.

## Open Questions

- Should a later change expose `maxFileBytes` and `maxFileCount` as settings
  keys? The factory takes both today, and the settings file describes paths
  only.
- Should a later change add a per-page quota or a signed client id? The route
  holds no identity today, and the record caps bound one batch only.
- Should a later change read the level from the settings file instead of
  `PENTIX_LOG_LEVEL`? The settings file describes paths today, and a level is a
  process concern.
- Should a later change add `child(context)` to `ILogger`, so a call site binds
  a session id once? The current call sites pass a fresh context object, and one
  interface stays smaller.
