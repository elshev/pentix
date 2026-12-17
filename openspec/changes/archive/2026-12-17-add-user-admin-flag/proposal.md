## Why

`User` holds only `id`, `name`, `type`, and `engineId`. The server therefore
cannot separate an operator from a player. A later administrative feature needs
one stored fact per user, and the API must already answer it.

## What Changes

- `User` gains a required `isAdmin` boolean. `createUser` defaults it to `false`,
  and only a non-human caller path sets it to `true`.
- The user JSON of every user-returning endpoint carries `isAdmin`: `POST /v1/users`,
  `GET /v1/users`, `GET /v1/users/{id}`, `POST /v1/auth/register`,
  `POST /v1/auth/login`, and `GET /v1/auth/session`.
- The SQLite store gains a `users.is_admin` column with the value `0` or `1` and
  the default `0`. The schema version moves from `5` to `6`. The migration script
  adds the column and keeps every row.
- No endpoint writes `isAdmin` `true`. An operator sets the column in the data
  file. A client-created user and a registered user are never admins.
- The browser carries `isAdmin` in `AuthUser` and in the cached profile. No
  control, label, or style shows it.
- The OpenAPI `User` schema documents `isAdmin`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `user-management`: `User` carries `isAdmin`, and every user JSON answer carries
  it. A created user and a registered user have `isAdmin` `false`.
- `storage-repositories`: the `users.is_admin` column, its `0`/`1` form, and
  schema version `6` with an additive column migration.
- `api-reference`: the OpenAPI `User` schema carries `isAdmin`.
- `client-settings-cache`: the cached profile carries `isAdmin`, and no UI element
  shows it.

## Impact

Affected code:

- `packages/pentix-core/src/user.ts`: the `isAdmin` field and its default.
- `apps/pentix-server/src/storage/sqlite.ts` and
  `apps/pentix-server/src/storage/memory.ts`: the column, the row read, and the
  upsert.
- `apps/pentix-server/src/api/schemas.ts`: the `User` schema field.
- `scripts/migrate-db.mjs`: the additive `users.is_admin` step.
- `apps/pentix-web/src/api/auth.ts` and `apps/pentix-web/src/auth/authStore.ts`:
  the `AuthUser` field and the profile read.
- `tests/pentix-core.test.mjs`, `tests/pentix-server.test.mjs`,
  `tests/pentix-database.test.mjs`, and `tests/pentix-web.test.mjs`: new cases.
- `GLOSSARY.md`, `README.md`, and `docs/decisions/README.md`: the new term, the
  data-file row text, and one index row after the archive.

Affected systems: the `pentix-core` user value, the server user JSON, and the
SQLite data file. No new dependency. No breaking request change.

Affected teams: the server owner, the storage owner, the browser owner, QA for
the four test files, and the documentation owner.

## Rollback plan

1. Run `npm run backup:server` before the deploy, so a version `5` copy of the
   data file exists.
2. Revert the change commit and rebuild. The old build reads a version `6` file
   as a file at or above its own version, so it keeps every row.
3. The `is_admin` column stays in the file. The old build selects four user
   columns, so it never reads the extra column.
4. If the column must not stay, restore the pre-deploy backup file and restart
   the server. No browser state depends on `isAdmin`, so no storage key changes.
