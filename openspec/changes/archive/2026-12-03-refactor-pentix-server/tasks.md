# Tasks — refactor pentix server

Every step keeps every route, status code, message text, and stored row unchanged. Run `npm run build:core` and `npm run build:server` after each step. Run `npm test` and `npm run lint` before you mark a step done.

## 1. Core owners

- [x] 1.1 Create `packages/pentix-core/src/api-version.ts` with `API_VERSION`, `API_BASE_PATH`, `API_DOCUMENT_VERSION`, and `versionedPath`, moved from `apps/pentix-server/src/api/version.ts` without an edit.
- [x] 1.2 Add `USER_TYPES` to `packages/pentix-core/src/user.ts` beside the `UserType` union.
- [x] 1.3 Export `API_VERSION`, `API_BASE_PATH`, `API_DOCUMENT_VERSION`, `versionedPath`, and `USER_TYPES` from `packages/pentix-core/src/index.ts`.
- [x] 1.4 Replace the body of `apps/pentix-server/src/api/version.ts` with one re-export of the four names, so no server import changes.
- [x] 1.5 Rebuild with `npm run build:core` and confirm the server and the web client still build.

## 2. Web endpoint constants

- [x] 2.1 Build `HIGH_SCORE_PATH`, `SESSION_IMPORT_PATH`, `AUTH_REGISTER_PATH`, `AUTH_LOGIN_PATH`, `AUTH_LOGOUT_PATH`, and `AUTH_SESSION_PATH` in `apps/pentix-web/src/api/endpoint.ts` through `versionedPath` from `#pentix/core`.
- [x] 2.2 Build `CLIENT_LOG_PATH` through `versionedPath` in the same module, so all 7 constants share one owner.
- [x] 2.3 Confirm each built path equals its current value, then run `npm test` for the web suite.

## 3. Route parts and route table

- [x] 3.1 Create `apps/pentix-server/src/api/route-parts.ts` with `jsonContent(schema)` and `errorResponse(description)`.
- [x] 3.2 Replace the 38 `content: { 'application/json': { schema: … } }` blocks in `api/routes.ts` with `jsonContent`.
- [x] 3.3 Replace the 7 copies of `description: 'A body was sent without a JSON content type.'` with one `UNSUPPORTED_MEDIA_TYPE_DESCRIPTION` constant.
- [x] 3.4 Move the 18 handlers into one module-level map keyed by the route config, so each path has one statement. `buildPentixRoutes` reads the map and throws when a config holds no handler.
- [x] 3.5 Map `PENTIX_ROUTE_CONFIGS` through `ROUTE_HANDLERS` in `buildPentixRoutes`, keeping the registration order.
- [x] 3.6 Keep every summary, tag, description, and status code of a route byte-identical.
- [x] 3.7 Confirm `GET /openapi.json` lists the same operations and schemas, and that `listPentixRouteKeys()` answers the same 18 keys.

## 4. UUIDv7 owner

- [x] 4.1 Export `UUID_V7_PATTERN` and `isUuidV7(value)` from `apps/pentix-server/src/request.ts`, and keep `checkUuid` on its current package-based validation.
- [x] 4.2 Delete the pattern copy in `api/schemas.ts` and import the owner.
- [x] 4.3 Delete the pattern copy in `high-scores.ts` and call `isUuidV7` in `achievedAtFromSessionId`, keeping the `undefined` answer for an id outside the form.
- [x] 4.4 Add `uuidPathParam(name, label)` to `api/schemas.ts` and build `GameReplayParamsSchema`, `GameHighScoreParamsSchema`, `HighScoreDetailParamsSchema`, and `idParams` through it.
- [x] 4.5 Keep every parameter message verbatim: `Game id must be a UUIDv7 value.`, `Session id must be a UUIDv7 value.`, `High score session id must be a UUIDv7 value.`, and `<label> must be a UUIDv7 value.`.
- [x] 4.6 Add one test that the pattern and the `uuid` package agree for a valid id and for an invalid id.

## 5. Missing-entity rejections

- [x] 5.1 Add `notFoundFor(label, id)` to `apps/pentix-server/src/http.ts`, which builds `<label> <id> was not found.`.
- [x] 5.2 Call it for the 9 not-found throws: `User`, `PentixGame`, `PentixGameSession`, `Demo run`, and `High score session`.
- [x] 5.3 Confirm each message text stays byte-identical, including `PentixGame ${session.gameId} was not found.`.

## 6. Score order and score views

- [x] 6.1 Create `apps/pentix-server/src/ranking.ts` with `compareText(a, b)` and `compareRankedRows(a, b)` over `{ score, achievedAt, rowId }`.
- [x] 6.2 Fold `compareHighScoreEntries` onto `compareRankedRows`, keeping `orderHighScoreEntries` as it is.
- [x] 6.3 Fold `compareRankedSessions` onto `compareRankedRows`.
- [x] 6.4 Call `compareText` for the engine id tie-break in `demo-runs.ts`.
- [x] 6.5 Export `toHighScoreView(row)` from `high-scores.ts` and delete `toHighScoreView` in `game-high-scores.ts`.
- [x] 6.6 Confirm a stored table, a ranked game, and a demo standing keep their order.

## 7. Stored-session guard

- [x] 7.1 Add `findStoredSession(sessionId)` and `findFinishedSession(sessionId)` to `PentixGameLifecycle`, which owns the session maps. The first keeps the detail route on its current rule, the second adds the `game-over` rule.
- [x] 7.2 Call `findStoredSession` from `high-score-details.ts` and delete its four-condition guard.
- [x] 7.3 Call `findFinishedSession` from `game-high-scores.ts` and delete its four-condition guard.
- [x] 7.4 Keep the `404` answer of both routes and their message text.

## 8. Error class and entry point

- [x] 8.1 Create `apps/pentix-server/src/errors.ts` with `PentixServerError`, which keeps the `name` and the optional `cause` of the current constructors.
- [x] 8.2 Make `SettingsError` in `settings.ts` a subclass of the base and let the module re-export it.
- [x] 8.3 Make `StorageError` in `storage/errors.ts` a subclass of the base and let the module re-export it.
- [x] 8.4 Confirm both class names and both `name` values stay as they are, so the suite and an operator message keep their text.
- [x] 8.5 Create `apps/pentix-server/src/cli-entry.ts` with `isExecutedModule(moduleUrl)` and call it from `main.ts` and `backup.ts`.

## 9. Lifecycle options object

- [x] 9.1 Replace the 6-parameter `PentixGameLifecycle` constructor with one `PentixGameLifecycleOptions` object.
- [x] 9.2 Pass one options object from `createPentixServer`. Keep every default: in-memory storage, the registered engines, the score service over the storage, and the no-op logger.
- [x] 9.3 Update the two `new PentixGameLifecycle(...)` calls in `tests/pentix-server.test.mjs`.
- [x] 9.4 Confirm a lifecycle built with the defaults keeps every current behavior.

## 10. Schema field owners

- [x] 10.1 Add `NonNegativeCountSchema` and replace the 12 `.int().nonnegative()` count fields with it.
- [x] 10.2 Add `base64TextSchema(label)` and replace the 5 base64 fields and their 5 messages with it.
- [x] 10.3 Add `EngineIdSchema` and replace the 2 `engineId` fields with it.
- [x] 10.4 Two session-shaped schemas do not share one field order, so the owner set is the field schemas rather than one `sessionSummaryFields` shape. A shared shape would reorder `GameReplaySession` in the document.
- [x] 10.5 Add `jsonObjectBodyMessage(label)` and replace the 6 body-object messages of the seven request schemas with it. It returns the message string, which is zod's shorthand for `{ error }`.
- [x] 10.6 Keep every message verbatim, including `Value must be a UUIDv7 value.`, `Achievement date must be a UTC date string.`, and `pieceIds must hold one id more than the number of pieces.`.
- [x] 10.7 Reflow the long lines in `CreateGameSessionRequestSchema` and `LogRecordSchema` to the file's current width.
- [x] 10.8 Confirm the OpenAPI document describes the same constraints, then run the schema test of the suite.

## 11. Remaining small duplications

- [x] 11.1 Add one `'PentixServer API'` constant to `api/docs.ts` and use it for the document title and the page title.
- [x] 11.2 Fold the two `Request JSON body is too large.` rejects in `app.ts:capJsonBody` into one local rejection.
- [x] 11.3 Read `context.createId ?? uuidv7` once in `createPentixServer` and pass the value to the lifecycle, the demo runs, and the import.
- [x] 11.4 Add one `absoluteUrl(baseUrl, path)` helper. Use it for the two `main.ts` log records and the startup banner, and delete the second copy of the trailing-slash trim.
- [x] 11.5 Kept the optional-field spread inline. A helper would add a cast or a generic per call, and the inline spread reads clearer at each site.
- [x] 11.6 Hold the high-score `ORDER BY score DESC, achieved_at ASC, session_id ASC` clause in one constant in `storage/sqlite.ts` and use it in the index, the select, and the overflow delete.
- [x] 11.7 Replace the inline `['ai', 'human']` loop in `storage/sqlite.ts` and the two list copies in `high-scores.ts` and `storage/memory.ts` with `USER_TYPES_BY_TABLE` from `pentix-core`, so no server module holds a second list.
- [x] 11.8 Add one `SessionRetainer` type alias for the three-part `retainSession` signature in `demo-runs.ts` and `session-imports.ts`.

## 12. Test fixtures

- [x] 12.1 Add `withServerHandle(open, run)` and `withServerContext(context, run)`, which open a server, run the callback, and close the server in a `finally` block. Add `fakeLifecycle(records, games)` for the score builders.
- [x] 12.2 Replace 57 server blocks with the new openers. A test that also releases a storage handle, and the IPv6 test that skips when the loopback is absent, keep their own `try` and `finally`.
- [x] 12.3 Add `createTempDataFile()` as the one creator of a temporary directory and delete its `cleanup` field. A `test.after` sweep deletes every directory, so the 47 copied cleanup calls are gone.
- [x] 12.4 Add `assertRejection(response, statusCode, messagePattern)` and use it at 7 sites. The other sites assert a specific body member and keep their own read, because the helper consumes the body.
- [x] 12.5 Add `JSON_CONTENT_TYPE` and replace the 3 content-type literals.
- [x] 12.6 Add `fixedHighScoreDate()` and replace the 7 `new Date(FIXED_HIGH_SCORE_DATE)` and clock copies.
- [x] 12.7 Keep `startDemoServer(context)` and reuse it. No `startAuthServer` helper exists, because the auth tests call `registerTestAccount` over the shared opener.
- [x] 12.8 Keep `API_BASE_PATH = '/v1'` and `assertUuidV7` local, and state in a comment why each is a second, independent statement of the rule.
- [x] 12.9 Confirm the test count stays at 180 and the test names do not change.
- [x] 12.10 Keep the single test file. A split also edits the `test` script and the docs, and this change does not need it.

## 13. Documentation and verification

- [x] 13.1 Leave the `docs/decisions/README.md` row to `/opsx:archive`, as the documentation rule requires.
- [x] 13.2 No new domain word reaches `GLOSSARY.md`. This change repoints the API version entry to `packages/pentix-core/src/api-version.ts`, because the old path no longer holds the value.
- [x] 13.3 Run `npm run build`, `npm test`, and `npm run lint`. The server, the web client, and the suite must pass.
- [x] 13.4 Confirm the `server-structure` delta matches the final module layout. No behavior requirement changes.
- [x] 13.5 Confirm no source file outside `packages/pentix-core/src/api-version.ts` holds a `/v1` literal, except the three deliberate statements in the suite: the `API_BASE_PATH` constant and two logged-path asserts. The route keys derive from the configs, so the server sources hold none.
- [x] 13.6 Import `pentix-core` through the `#pentix/core` subpath in the server sources and the tests, and guard it with `no-restricted-imports` in `eslint.config.js`. The rule lives in `.clinerules/rules.md`.

