## Why

`apps/pentix-server` grew feature by feature, so one rule now lives in several files. `api/routes.ts` repeats the same error-response block 38 times, lists its 18 routes twice, and states 7 body-less-`415` descriptions. Two modules hold a UUIDv7 pattern. Four hold the user-type list, two hold a guard over a stored session, and two hold an identical error-class constructor. The web client states the `/v1` segment again in 7 endpoint constants.

`tests/pentix-server.test.mjs` carries the same problem at 7068 lines and 180 tests. 45 tests open a server with one copy of the same `try`/`finally` block. 47 tests build a temporary data file with one copy of the same cleanup. 12 tests assert a `400` and read the message with one copy of the same two lines.

Every copy is a place where a rule can drift with no failing test. `refactor-pentix-core` set the rule for the core: one module owns each shared rule, and one fixture set serves the tests. This change applies that rule to the server and its suite.

## What Changes

- Add `apps/pentix-server/src/api/route-parts.ts` and build every route response through it. One helper answers the JSON content block, and one helper answers the `{ message }` error block for a status code and a description. The 38 copy-pasted blocks come from two helpers.
- Pair each route config with one handler factory in one map. The map keys on the config, so each path has one statement, and a config without a handler fails with a clear error.
- Move the UUIDv7 pattern, the user-type list, and the not-found rejection to one owner each. `request.ts` owns the pattern, `pentix-core` owns `USER_TYPES` beside the `UserType` union, and one `notFound(...)` helper owns the 9 not-found rejections.
- Move `API_VERSION`, `API_BASE_PATH`, and `versionedPath` into `packages/pentix-core/src/api-version.ts`. The server and the browser client import the names from `pentix-core`, so no module repeats the segment. `apps/pentix-web/src/api/endpoint.ts` and `apps/pentix-web/src/logging/endpoint.ts` build their 7 constants through `versionedPath`, so the `/v1` segment has one owner in the repository.
- Add `USER_TYPES` to `pentix-core` beside `UserType`, so the union and its value list cannot drift.
- Merge the projections and the order rules. One `toHighScoreView` serves both score modules, and one comparator serves the stored rows and the ranked game sessions.
- Move the stored-session read onto `PentixGameLifecycle`, which owns the maps, and keep the two rules it needs.
- Merge `SettingsError` and `StorageError` into one base class that takes its name, and merge the two executed-module guards into one `isExecutedModule` helper.
- Add `uuidPathParam(name, label)` to `api/schemas.ts` and build the three hand-written UUIDv7 path-parameter schemas through it. The pattern itself moves to `request.ts`.
- Rebuild `api/schemas.ts` on shared field schemas: one non-negative count, one base64 text field, one engine id, one session identity. The 12 non-negative counts and the 5 base64 messages come from one owner each.
- Replace the 6-parameter `PentixGameLifecycle` constructor with one options object.
- Rebuild `tests/pentix-server.test.mjs` around fixtures: `withServer`, `withTempDataFile`, `assertRejection`, `apiPath`, and the auth and demo helpers. A test states only what it checks.
- No public API change. Every response shape, status code, message text, header, and stored row stays identical.
- No behavior change. Every error message, order rule, and score stays identical.

## Capabilities

### New Capabilities

- `server-structure`: one module owns each rule that more than one `apps/pentix-server` module needs. The capability names the route-part helpers, the API version owner, the UUIDv7 form, the user-type list, the score order, and the test fixtures.

### Modified Capabilities

None. No requirement changes. The `/v1` prefix keeps its one owner, and this change moves that owner to `pentix-core` with a re-export. Every specified behavior stays as it is.

## Impact

Affected code:

- `apps/pentix-server/src/api/routes.ts`, `schemas.ts`, `version.ts`, `docs.ts`, `responses.ts` (new `route-parts.ts`)
- `apps/pentix-server/src/app.ts`, `server.ts`, `main.ts`, `backup.ts`, `settings.ts`, `high-scores.ts`, `best-sessions.ts`, `game-high-scores.ts`, `high-score-details.ts`, `demo-runs.ts`, `session-imports.ts`
- `apps/pentix-server/src/storage/entities.ts`, `errors.ts`, `high-scores.ts`, `memory.ts`, `sqlite.ts`
- `packages/pentix-core/src/api-version.ts` (new), `user.ts`, `index.ts`
- `apps/pentix-web/src/api/endpoint.ts` (7 constants only)
- `tests/pentix-server.test.mjs`

Affected APIs: none. The OpenAPI document keeps every operation, schema, and description. No route path, status code, header, or body changes.

Affected dependencies: none. This change adds no package and removes no package.

Affected systems: `pentix-core` gains additive exports, so the server, the web client, and the tests must build and pass after the change.

## Rollback plan

Revert the commits of this change. The change moves code and stores no new data, so a revert needs no migration. `npm run build:core` and `npm run build:server` rebuild the output. A database file written during the change keeps its schema version `3`.

## Affected teams

One team owns `pentix-core`, the server, and the web client in this repository. No external team consumes the server code or the test fixtures. The web client needs one edit, because its endpoint constants move to the shared owner.
