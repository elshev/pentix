## 1. Shared settings snapshot

- [x] 1.1 Add `UserSettingsSnapshot` to `packages/pentix-core/src/user-settings.ts` as `{ settings: UserSettings; updated: string | null }`.
- [x] 1.2 Export `UserSettingsSnapshot` from `packages/pentix-core/src/index.ts`.
- [x] 1.3 Test that the built package declaration exports `UserSettingsSnapshot`.

## 2. Storage and migration

- [x] 2.1 Change `UserSettingsRepository` to read and write `UserSettingsSnapshot` values.
- [x] 2.2 Add `updated TEXT` to `CREATE TABLE user_settings` and set `STORAGE_SCHEMA_VERSION` to `5`.
- [x] 2.3 Read `updated` in the SQLite row and accept only `null` or a UTC date.
- [x] 2.4 Write `settings` and `updated` in the upsert and return both from `findByUserId`.
- [x] 2.5 Implement the snapshot behavior in the in-memory settings repository.
- [x] 2.6 Add `user_settings.updated` in `scripts/migrate-db.mjs` only when the table exists.
- [x] 2.7 Update the database and server storage tests for the round trip, `null`, an invalid UTC value, and schema version `5`.

## 3. Server settings API

- [x] 3.1 Give `UserSettingsService` an optional `clock` and answer `{ settings, updated }`.
- [x] 3.2 Answer `{ settings: EMPTY_USER_SETTINGS, updated: null }` when the user has no row.
- [x] 3.3 Add the required `updated` field to `UserSettingsResponseSchema` and keep the request body at `{ settings }`.
- [x] 3.4 Return the full snapshot from both settings handlers.
- [x] 3.5 Update the server tests for the first write, the legacy row, the replace time, and the OpenAPI schema.

## 4. Browser settings cache module

- [x] 4.1 Create `apps/pentix-web/src/settings/settingsCache.ts` with the storage accessors and cache key.
- [x] 4.2 Store `{ version: 1, settings, updated }` and reject every value outside the `UserSettings` shape.
- [x] 4.3 Guard every storage access so a missing or throwing storage keeps the game playable.
- [x] 4.4 Add cache tests for read back, two user ids, malformed values, missing storage, and a guest read.

## 5. Browser settings read and write

- [x] 5.1 Extend the client result to carry `UserSettingsSnapshot` and reject any other body.
- [x] 5.2 Cache the snapshot after a `200` and use the cache only when the server is unavailable.
- [x] 5.3 Keep the error state and the defaults when no valid cache entry exists.
- [x] 5.4 Write the cache before the `PUT` and write the answered snapshot after a `200`.
- [x] 5.5 Reject a `401` through the existing path and read no cache.
- [x] 5.6 Read `snapshot.settings` in the game hydration and keep the existing identity rules.
- [x] 5.7 Add tests for the server-wins case, the cache fallback, a missing cache, a failed `PUT`, and a `401`.

## 6. Last accepted identity

- [x] 6.1 Add `AUTH_PROFILE_STORAGE_KEY = 'pentix.auth.profile'` with `{ fingerprint, user, expiresAt }`.
- [x] 6.2 Write the profile on register, login, and session restore. Delete it on logout and on `401`.
- [x] 6.3 Restore an identity only after a network failure or a `5xx` answer and only with a matching unexpired profile.
- [x] 6.4 Add tests for a matching profile, a `401` that clears both keys, another token, and an expired profile.

## 7. Documentation and verification

- [x] 7.1 Update `README.md` for schema version `5`, the `updated` column, the cache, and the offline fallback.
- [x] 7.2 Update `docs/foundation.md` for the snapshot, the cache, the profile, and the migration step.
- [x] 7.3 Update `GLOSSARY.md` with the snapshot, the settings cache, and the cached profile.
- [x] 7.4 Run `npm run build` and fix every TypeScript error.
- [x] 7.5 Run `npm run lint` and fix every reported problem.
- [x] 7.6 Run `npm test` and confirm the four test files pass with exit code `0`.
