## Why

`PentixServer` already stores one settings document per user, but the browser
keeps no copy. When the server is unreachable, the first settings read fails.
The page then falls back to `DEFAULT_USER_SETTINGS`, so the player loses rotation,
starting level, next-piece, and AI choices. The `user_settings` row also carries
no modification time, so a cached document cannot record when the server last
changed it.

## What Changes

- The `user_settings` row gains a nullable `updated` column that holds the UTC
  date of the last replace. A row written before this change reads `null`.
- `GET /v1/users/{id}/settings` and `PUT /v1/users/{id}/settings` answer
  `{ settings, updated }`, so a client can keep the server UTC date with its
  cached copy.
- The SQLite store moves to schema version `5`. `scripts/migrate-db.mjs` adds the
  column to an older file, and SQLite keeps every existing settings row.
- The browser writes the full settings document to a per-user
  `localStorage` entry on every change, then sends the existing full-document
  `PUT`. A failed `PUT` keeps the cache and the local value.
- A successful settings read replaces the cached entry, so the server wins
  whenever it answers.
- A settings read that cannot reach the server applies the cached document of
  that user instead of the defaults. A server answer of `400`, `403`, or `429`
  keeps the defaults. A valid cache entry is used only for its own user, so two
  players who share a browser never read each other's settings.
- The browser stores the last accepted user profile beside the auth token. The
  profile carries a token fingerprint and the session expiry. A network failure
  during session restore keeps that signed-in identity, so a fully offline start
  can select the cached settings. A `401` still drops the token and the profile.
- A guest reads and writes no settings cache and still plays on the defaults.
- `README.md`, `docs/foundation.md`, and `GLOSSARY.md` describe the cache, the
  offline start, and the `updated` column.

## Capabilities

### New Capabilities

- `client-settings-cache`: the per-user browser cache, its write-through rule,
  its fallback on an unavailable server, and the cached identity that makes an
  offline start possible. It also holds the privacy rule that a guest reads and
  writes none of it.

### Modified Capabilities

- `user-settings`: the settings resource answers its stored `updated` value, and
  a replace records the clock value.
- `storage-repositories`: the `user_settings` table gains the nullable `updated`
  column, and the store moves to schema version `5`.
- `api-reference`: the settings response schema documents the `updated` field
  for both operations.
- `browser-gameplay`: a failed first settings read applies the cached document,
  and every change mirrors to the cache before it sends the server write.
- `auth-form-autofill`: the page may store the last accepted user profile and
  the settings cache, while it still stores no password value.

## Impact

- `packages/pentix-core/src/`: one shared settings-record type that carries the
  document and its `updated` value, plus its export from `index.ts`.
- `apps/pentix-server/src/`: `user-settings.ts`, the settings routes and schemas,
  the storage entities and repository contract, `storage/sqlite.ts`, and the
  in-memory store.
- `scripts/migrate-db.mjs`: the additive `user_settings.updated` column.
- `apps/pentix-web/src/`: a new settings-cache module, `api/userSettings.ts`,
  `games/pentix/useUserSettings.ts`, `games/pentix/Game.tsx`,
  `auth/authStore.ts`, `auth/useAuth.ts`, and `App.tsx`.
- `tests/pentix-core.test.mjs`, `tests/pentix-server.test.mjs`,
  `tests/pentix-database.test.mjs`, and `tests/pentix-web.test.mjs`: the new
  column, the response field, the cache behavior, and the offline start.
- Dependencies: none. `localStorage` already backs the auth token, and
  `pentix-core` already owns UTC dates.
- Affected teams: the server API owner, the storage owner, the browser client
  owner, the documentation owner, and QA for the four test files.

## Rollback plan

1. Run `npm run backup:server` before the deploy, so a version `4` copy of the
   data file exists.
2. Revert the change commit and rebuild. The old build opens a version `5` file,
   reads the extra `updated` column as unused data, and rewrites
   `PRAGMA user_version` to `4`. No row is dropped, because the old open only
   creates missing tables.
3. The old browser build ignores both new `localStorage` keys. The auth token key
   keeps its current form, so a player stays signed in.
4. If the extra column must not stay, restore the pre-deploy backup file and
   restart the server. Every settings document and user returns to its
   pre-deploy value.
