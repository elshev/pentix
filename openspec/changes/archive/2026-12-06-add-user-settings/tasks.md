## 1. Shared settings primitive

- [x] 1.1 Add `packages/pentix-core/src/user-settings.ts` with the
  `RotateDirection`, `UserSettings`, `UserGameSettings`, and
  `UserHighScoreSettings` types, plus the frozen `DEFAULT_USER_SETTINGS` value from
  design D2 and D3.
- [x] 1.2 Export the settings type and default from
  `packages/pentix-core/src/index.ts`.
- [x] 1.3 Add `tests/pentix-core.test.mjs` cases that assert the four default
  values, that `{}` is a valid `UserSettings`, and that the level bounds are
  `0` and `9`.

## 2. Settings storage and schema version 4

- [x] 2.1 Add `UserSettingsRepository` to
  `apps/pentix-server/src/storage/repositories.ts` with `findByUserId(userId)`
  and `save(userId, settings)`, and add `userSettings` to `PentixStorage`.
- [x] 2.2 Add the `user_settings` table to `SCHEMA_SQL` in
  `apps/pentix-server/src/storage/sqlite.ts` with `user_id TEXT PRIMARY KEY` and
  `settings TEXT NOT NULL DEFAULT '{}'`.
- [x] 2.3 Raise `STORAGE_SCHEMA_VERSION` to `4` and keep the existing additive
  `CREATE TABLE IF NOT EXISTS` open, so a version `3` file gains the table
  without a reset.
- [x] 2.4 Implement the SQLite repository with a `SELECT ... WHERE user_id = ?`
  read and an upsert write through `JSON.stringify`. The read fails with
  `StorageError` when the stored text is not a JSON object.
- [x] 2.5 Implement the in-memory repository in
  `apps/pentix-server/src/storage/memory.ts` with one `Map<string,
  UserSettings>`.
- [x] 2.6 Keep `scripts/migrate-db.mjs` unchanged, because the normal open
  creates the missing table. Confirm this in a test instead of adding a second
  migration path.
- [x] 2.7 Add `tests/pentix-database.test.mjs` cases for the version `3` to `4`
  open. Cover an absent row, a full round trip, a replace, and a user row that
  keeps every column. Cover a stored array value that throws `StorageError`.
- [x] 2.8 Add `tests/pentix-server.test.mjs` cases for the in-memory repository
  round trip and the settings table of a reopened SQLite store.

## 3. Settings service and API

- [x] 3.1 Add `apps/pentix-server/src/user-settings.ts` with a small service.
  It reads `UserSettingsRepository.findByUserId` and answers `{}` for an absent
  row. It replaces through `save`. The logger records the user id and the change,
  never the settings values.
- [x] 3.2 Add `UserSettingsSchema`,
  `UpdateUserSettingsRequestSchema`, and `UserSettingsResponseSchema` to
  `apps/pentix-server/src/api/schemas.ts`. Use strict nested objects and
  `MIN_GAME_LEVEL`/`MAX_GAME_LEVEL` for `game.startingLevel`.
- [x] 3.3 Declare `GET /v1/users/{id}/settings` and
  `PUT /v1/users/{id}/settings` in `apps/pentix-server/src/api/routes.ts` under
  the `Settings` tag, with the `authorization` header and `200`, `400`, `401`,
  and `403` responses.
- [x] 3.4 Implement both handlers. Resolve the bearer token and answer `403` when
  the token user id differs from the path id. Read or replace the document and
  answer the stored document.
- [x] 3.5 Add the service to `PentixServices` and build it in
  `createPentixServer` from `storage.userSettings`. Register the two handlers in
  the route table.
- [x] 3.6 Add `tests/pentix-server.test.mjs` cases for a guest `401`, the owner
  `200`, and another user `403`. Cover a malformed id `400`, an unknown field
  `400`, and a level outside `0`-`9` `400`. Cover a `{}` replace and a failed
  write that changes nothing.
- [x] 3.7 Extend the OpenAPI contract test so the documented route set includes
  both settings operations and their `Settings` tag and schemas.

## 4. Browser API client

- [x] 4.1 Add `USER_SETTINGS_PATH`, `userSettingsEndpoint(origin, userId)`, and
  the `/settings` suffix to `apps/pentix-web/src/api/endpoint.ts`.
- [x] 4.2 Add `apps/pentix-web/src/api/userSettings.ts` with
  `readUserSettings(fetchImpl, endpoint, token)` and
  `writeUserSettings(fetchImpl, endpoint, token, settings)`, a shared result
  type, the `{ settings }` body, the `Authorization` header, and the existing
  unavailable message on a network failure.
- [x] 4.3 Add `tests/pentix-web.test.mjs` cases for the endpoint form, the GET
  and PUT requests, a valid answer, a server `{ message }` failure, and an
  unreachable server.

## 5. Browser settings state

- [x] 5.1 Add an `applySettings` action to
  `apps/pentix-web/src/engine/gameReducer.ts` that replaces `state.settings`
  without touching a running session. Derive `DEFAULT_SETTINGS` from
  `DEFAULT_USER_SETTINGS`.
- [x] 5.2 Add the mapping helpers between `GameSettings`, `showAiScores`, and
  `UserSettings`. Include the merge of a partial stored document over the
  defaults.
- [x] 5.3 Add `apps/pentix-web/src/games/pentix/useUserSettings.ts` with the
  `guest`, `loading`, `ready`, and `error` states. It reads once per token and
  user id and guards the newest answer. A `401` calls the rejection callback.
  A change replaces the full document.
- [x] 5.4 Wire `Game.tsx` to hydrate through `applySettings` and set
  `showAiScores` from the stored document once. Send the full document after a
  game-setting or AI change. Keep every save disabled until the first read
  settles.
- [x] 5.5 Gate the initial high-score read on the settings state so the first
  request uses the stored `type`. Keep the existing refresh rule after an import.
- [x] 5.6 Reset the game settings and `showAiScores` to their defaults on logout
  or a rejected token. Keep a guest change in page memory only.
- [x] 5.7 Add `tests/pentix-web.test.mjs` cases for the first paint with no
  `PUT` and hydration of all four settings. Cover a save on each change, a guest
  that sends nothing, and a failed read that keeps defaults. Cover a `401` that
  rejects the token, a failed save that keeps the local value, and the initial
  score read for both stored filter values.

## 6. Documentation and verification

- [x] 6.1 Update `README.md` to name the `user_settings` table and schema version
  `4`.
- [x] 6.2 Update `docs/foundation.md` with the table, the JSON document, the
  separate repository, and the version `4` open.
- [x] 6.3 Add the `User settings` term to `GLOSSARY.md`, including the stored
  default `{}` and the four settings.
- [x] 6.4 Update the schema version assertion in `tests/pentix-server.test.mjs`
  from `3` to `4`. Confirm every other test that reads `user_version`.
- [x] 6.5 Run `npm run build`, `npm run lint`, and `npm test`. Fix every new
  failure.

