## Context

`apps/pentix-server` holds 26 source files, and `tests/pentix-server.test.mjs` is one file of 7068 lines with 180 tests. `refactor-pentix-core` set one rule for the core package: one module owns each shared rule, and one fixture set serves the tests. The server did not get that pass. A scan of the sources found these copies:

| Rule | Copies | Evidence |
| --- | --- | --- |
| `{ 'application/json': { schema } }` content block | 38 | `api/routes.ts`, every `responses` entry |
| `description: 'A body was sent without a JSON content type.'` | 7 | `api/routes.ts:87, 142, 172, 237, 267, 353, 508` |
| `throw new HttpError(HttpStatus.notFound404, …)` | 9 | `server.ts:331, 337, 361, 366` and `routes.ts:588, 647, 676, 706, 720` |
| UUIDv7 pattern | 2 | `api/schemas.ts:49-50` and `high-scores.ts:25-26` |
| UUIDv7 path-parameter schema, hand-built | 3 | `schemas.ts:182-192`, `276-289`, `421-431`. Only the `id` form uses `idParams` |
| User-type list | 4 | `high-scores.ts:23`, `storage/memory.ts:29`, `storage/sqlite.ts:914`, `schemas.ts:113` |
| `HighScoreView` projection from five fields | 2 | `high-scores.ts:118-126` and `game-high-scores.ts:33-43` |
| Score, then date, then id order | 2 | `storage/high-scores.ts:9-18` and `best-sessions.ts:53-66`. `demo-runs.ts:203-211` states the id tie-break a third time |
| Guard over a stored session, its log, and its game | 2 | `high-score-details.ts:69-76` and `game-high-scores.ts:57-64` |
| Error class with one constructor | 2 | `settings.ts:9-14` and `storage/errors.ts:5-10` |
| Executed-module guard | 2 | `main.ts:63-72` and `backup.ts:16-24` |
| `context.createId ?? uuidv7` | 3 | `server.ts:444, 460, 496` |
| `Request JSON body is too large.` rejection | 2 | `app.ts:113-127` |
| `PentixServer API` title | 2 | `api/docs.ts:54, 71` |
| `z.number().int().nonnegative()` | 12 | `api/schemas.ts` |
| `… must be a base64 string.` message | 5 | `api/schemas.ts:404, 409, 413, 493, 517` |
| `engineId` field with `Value must be a demo engine id.` | 2 | `schemas.ts:296-299` and `526-529` |
| `… must be a JSON object.` body message | 6 messages over 7 schemas | `schemas.ts:313, 331, 344, 648, 659, 673, 690, 754` |
| `...(value === undefined ? {} : { value })` optional field | 9 | server sources |
| High-score `ORDER BY` rank clause | 3 | `storage/sqlite.ts:122, 754, 775` |
| Version segment `/v1` | 7 | `apps/pentix-web/src/api/endpoint.ts:2-17` |

The suite carries the same problem:

| Smell | Count | Evidence |
| --- | --- | --- |
| One copy of the open, `try`, and `finally` close block | 45 tests | `const handle = await startTestServer()` |
| One copy of the temporary-file setup and cleanup | 47 tests | `const temp = await createTempDataFile()` |
| One copy of the status-then-message rejection assert | 12 | `assert.equal(response.status, 400` |
| `'application/json; charset=utf-8'` literal | 3 | |

`apps/pentix-server/src/api/version.ts` already owns the prefix for the server, and `api-versioning` requires one owner. The web client and the tests each state the prefix again, so the repository holds three statements of one value.

## Goals / Non-Goals

**Goals:**

- Hold each rule that more than one server module needs in one module.
- Give the version segment one owner for the server, the web client, and the document.
- Keep every route path, status code, header, body field, order rule, and message text unchanged.
- Give `tests/pentix-server.test.mjs` shared fixtures, so a test states only what it checks.
- Keep the change reviewable. Each step builds and passes the suite on its own.
- Record the single-owner rule as the `server-structure` requirement, so later work keeps the layout.

**Non-Goals:**

- No change to a route path, a request schema, a response schema, a status code, or a message text.
- No change to the OpenAPI document. It lists the same operations, schemas, and descriptions.
- No storage change. The schema stays at version `3`, and no row changes shape.
- No new dependency and no new build step.
- No split of the test file. The `test` script in `package.json` lists its files, so a split also edits the script and the docs.
- No edit to `apps/pentix-web` beyond the 7 endpoint constants that carry the version segment.

## Decisions

### Decision 1: One module builds every route part

Create `apps/pentix-server/src/api/route-parts.ts` with two functions:

```ts
export function jsonContent<T extends z.ZodType>(schema: T) {
  return { 'application/json': { schema } }
}

export function errorResponse(description: string) {
  return { description, content: jsonContent(ErrorResponseSchema) }
}
```

A route states `content: jsonContent(UserSchema)` and `400: errorResponse('The body or name is invalid.')`. The 38 content blocks and the 7 repeated descriptions come from those two helpers. Each helper returns a fresh object literal, so two routes never share one response object.

Why not one `apiRoute()` wrapper over `createRoute`: `RouteHandler<typeof route>` needs the literal type of each response map. A wrapper that widens the map to `Record<number, unknown>` loses that check, and a handler could answer an undeclared status.

### Decision 2: One route table

Move the handler table to one module-level `Map` keyed by the route config itself:

```ts
const ROUTE_HANDLERS = new Map<PentixRouteConfig, PentixHandlerFactory>([
  [createGameRoute, ({ lifecycle }) => asRouteHandler<typeof createGameRoute>(…)],
  …
])
```

`buildPentixRoutes` maps `PENTIX_ROUTE_CONFIGS` through that map, so each path has one statement, in its config. A config without an entry throws an error that names the route key, and the suite asserts the same pairing.

Why a map and not a `Record` keyed by `METHOD /path`: a literal key would hold the path a second time. A computed key from `versionedPath` widens to `string`, so the exhaustiveness check would go. The map keeps one statement of the path and one lookup.

Rejected: an `operationId` field. It would add a field to the OpenAPI document, and `api-reference` lists what each operation carries.

### Decision 3: The version segment has one owner, in `pentix-core`

Create `packages/pentix-core/src/api-version.ts` with `API_VERSION`, `API_BASE_PATH`, `API_DOCUMENT_VERSION`, and `versionedPath`. The server and the browser client import those names through the `#pentix/core` subpath that the root `package.json` declares. `versionedPath` returns a literal path type, so a route config keeps its literal path.

Why `pentix-core`: the browser client cannot import server code, and the module needs no dependency. The core already owns the wire-level names `CORRELATION_ID_HEADER` and `AUTH_TOKEN_PREFIX`, so an API version sits in that family.

Why no server `api/version.ts`: a re-export module would carry no rule of its own. The two server modules that need the names import them from the one owner.

Rejected: a browser constant compared against the server constant by a test. The two copies drift in silence until someone runs that one test, and the repository still holds two statements of one value.

### Decision 4: The user-type list lives beside its union

Add `USER_TYPES` to `packages/pentix-core/src/user.ts` and to the barrel. `schemas.ts` builds `z.enum(USER_TYPES)`, and both storage modules and their loops read the same list.

Why not a server-local list: `schemas.ts` is the API layer, and it would import a value from the storage layer. No module takes that direction today. The union already lives in the core, so the list belongs there.

### Decision 5: One UUIDv7 form, and one path-parameter builder

`request.ts` exports `UUID_V7_PATTERN` and `isUuidV7(value)`. `checkUuid` keeps its current package-based check, and the suite gains one assertion that the pattern and the package answer agree for a sample id. `schemas.ts` gains `uuidPathParam(name, label)`, which serves `gameId`, `sessionId`, and the existing `id` form. `high-scores.ts` calls `isUuidV7` before it parses the timestamp.

Why two checks stay: the zod pattern documents the form in the OpenAPI document, and the `uuid` package check answers a validation. The pattern is one value in one module.

### Decision 6: One score order

Create `apps/pentix-server/src/ranking.ts` with `compareText(a, b)` and `compareRankedRows(a, b)`. A ranked row states `score`, `achievedAt`, and `rowId`. `storage/high-scores.ts` projects a `HighScoreEntry` onto those fields, and `best-sessions.ts` projects a `RankedGameSession`. `demo-runs.ts` uses `compareText` for its id tie-break.

Why one comparator: the same rule orders the stored table, the ranked game sessions, and the tie-break of a demo standing. A new rank field is one edit.

Rejected: one comparator over a union of the two row shapes. It would need optional fields and a check per field, and the rule would read worse than the projection.

### Decision 7: One stored-session read and one score view

`PentixGameLifecycle` owns the lookup, because it owns the maps: `findStoredSession(sessionId)` answers `{ session, log, game }` or `undefined`, and `findFinishedSession(sessionId)` adds the `game-over` rule. `high-score-details.ts` calls the first, which keeps its current rule. `game-high-scores.ts` calls the second.

Export `toHighScoreView(row: HighScoreView)` from `high-scores.ts` and call it from `game-high-scores.ts`. It takes the five fields that every score body carries, so no second field list exists.

Rejected: a helper module for the lookup. It read only lifecycle data, and it forced every test stub to carry the derived methods.

### Decision 8: One rejection helper for a missing entity

Add to `http.ts`:

```ts
export function notFoundFor(label: string, id: string): HttpError {
  return new HttpError(HttpStatus.notFound404, `${label} ${id} was not found.`)
}
```

The five messages stay byte-identical. `User`, `PentixGame`, `PentixGameSession`, `Demo run`, and `High score session` pass as the label.

### Decision 9: One error base class and one entry guard

Create `apps/pentix-server/src/errors.ts` with `PentixServerError`. `SettingsError` and `StorageError` become one-line subclasses of it, so both names, both `name` values, and both messages stay. `settings.ts` and `storage/errors.ts` re-export their class from the new module, so no import changes.

Add `isExecutedModule(moduleUrl)` to `apps/pentix-server/src/cli-entry.ts`. `main.ts` and `backup.ts` call it instead of comparing `process.argv[1]` with `fileURLToPath(import.meta.url)`.

Why keep two class names: an operator message names the failing area, and the suite asserts each class by name. One base class removes the copied constructor and gives a caller one type to catch.

### Decision 10: One options object for the lifecycle

`new PentixGameLifecycle({ createId, selectPieceId, storage, demoEngines, highScores, logger })` replaces the 6-parameter constructor. `AuthService` and `DemoRunService` already take one options object.

Why now: the constructor gained its sixth positional parameter, and one call in the suite reads `new PentixGameLifecycle(() => uuidv7(), undefined, storage, [])`. Two call sites in the suite change, and no behavior changes.

### Decision 11: One owner per schema field

`api/schemas.ts` gains these owners and uses them:

- `NonNegativeCountSchema` for `score`, `clearedLines`, and `blocks`.
- `base64TextSchema(label)` for `cells`, `availablePieceIds`, `pieceIds`, and the replay `pieceIds`.
- `EngineIdSchema` for the two `engineId` fields.
- `NameTextSchema` for six non-empty name fields.
- `jsonObjectBodyMessage(label)` for the body message of the seven request schemas. It returns the message string, which is zod's shorthand for the `{ error }` parameter.

Why no single session shape: the five session-shaped schemas do not share one field order. `GameReplaySession` puts `engineId` and the seed fields between `name` and `score`, so a shared shape would reorder its properties in the document. The field schemas carry the rule instead.

### Decision 12: The suite holds fixtures, not copies

Add to `tests/pentix-server.test.mjs`:

- `withServerHandle(open, run)` opens a server through `open`, runs the callback, and closes the server in a `finally` block. `withServerContext(context, run)` supplies the common context form.
- `createTempDataFile()` is the one creator of a temporary data directory. It records the directory, and one `test.after` hook removes every recorded directory, so a test holds no cleanup call.
- `assertRejection(response, statusCode, messagePattern)` asserts the status and the `{ message }` body once, and matches an optional message pattern. It reads the body, so a test that reads a specific body member keeps its own read.
- `fakeLifecycle(records, games)` builds one fake lifecycle for the score builders, so a test states only its records and games.
- `JSON_CONTENT_TYPE` states `'application/json; charset=utf-8'` once.
- `fixedHighScoreDate()` states the fixed achievement instant once.
- `startDemoServer(context)` and `registerTestAccount(handle, name, password)` replace their inline copies.

A test that also releases a storage handle keeps its own `finally`, because the opener owns the server only. The IPv6 test keeps its block too, because it skips when the loopback is absent.

Why one opener helper and not two: the demo and auth tests pass different contexts, so `withServerHandle` takes the open call. A dedicated `withServer` would only wrap `startTestServer` and add a third name for one behavior.

`API_BASE_PATH = '/v1'` and `assertUuidV7` stay local on purpose. Each states a rule a second time, so a change in the server fails a test instead of passing through a shared import. A comment in each helper states why.

### Decision 13: Rejected alternatives

- Split the test file into one module per area. The `test` script names its files, so the split also edits `package.json`, the docs, and every failure report. The task list keeps the split out of this change.
- Replace every `Object.freeze` with one helper. The frozen values differ in shape and in nesting, and one helper would add a cast per call.
- Merge `ClientLogService.write` with `ILogger`. A batch record carries a browser clock and a `source` field, so the two calls are not the same call.
- Derive the storage SQL from one column table. One column table per table would need a query builder, and the three statements per table read better than one generated string.
- Fold `demo-runs.ts` into `server.ts`. The demo batch owns its own queue, and `server.ts` is a lifecycle.

A sequence diagram does not apply, because this change adds no message flow and keeps every call in-process. The request path through the middleware, the router, and a handler stays as it is.

## Risks / Trade-offs

- [A moved helper changes a message or a status] → Keep every message verbatim. The task list names each message that must survive. The suite matches most messages, so a drift fails at once.
- [The route-table refactor weakens the handler typing] → Build after the step. `npm run build:server` fails on a handler whose status or body leaves its route config, and the suite keeps the route-key test.
- [A core edit breaks the web build] → The new core module imports nothing, and the two new names are additive. Run `npm run build` and `npm test` after the core step.
- [A fixture edit hides a weakened test] → Edit the fixtures first and the assertions second. Run the suite after each group and check that the count stays at 180 and the test names do not change.
- [The web endpoint edit changes a path] → The values stay identical. `tests/pentix-web.test.mjs` asserts the built endpoints.
- [The change grows past review] → Use one commit per module group. The task order puts the low-risk moves first.

## Migration Plan

1. Add the core owners, then rebuild with `npm run build:core`.
2. Add the server owners and change their callers. Rebuild with `npm run build:server` after each group.
3. Change `apps/pentix-web/src/api/endpoint.ts`, then run `npm run build:web`.
4. Rebuild the suite fixtures, then run `npm test` and `npm run lint`.
5. Revert one commit to roll back one step. The change stores no data, so a revert needs no migration.

## Open Questions

- Should `pentix-core` own the whole error envelope, such as the `{ message }` body, or only the version segment? This change moves the version segment only, because the envelope belongs to the server's transport.
- Should the test file split into one module per area? The split needs a `package.json` change and a documentation line. This change keeps the single file and records the question.

