# Design: User admin flag

## Context

`packages/pentix-core/src/user.ts` defines `User` with `id`, `name`, `type`, and
an optional `engineId`. `createUser` freezes the value and defaults `type` to
`human`. `apps/pentix-server/src/api/schemas.ts` mirrors the type in `UserSchema`,
so every user JSON answer carries the same four fields.

The SQLite store keeps one `users` row per user with `id`, `name`, `type`,
`engine_id`, and `password_hash`. `SCHEMA_SQL` and `scripts/migrate-db.mjs` own the
table shape. `STORAGE_SCHEMA_VERSION` is `5`.

`POST /v1/auth/register` creates a human user with a password credential.
`POST /v1/users` creates a human user without a credential. The server seeds one
AI user per demo engine at startup.

The browser keeps the last accepted `AuthUser` in `pentix.auth.profile`.
`authUserOf` in `apps/pentix-web/src/auth/authStore.ts` accepts only the fields of
`AuthUser`.

Stakeholders are the server owner, the storage owner, the browser owner, and QA.

## Goals / Non-Goals

**Goals:**

- `User` carries one boolean `isAdmin` field.
- Every user JSON answer carries `isAdmin`.
- The value is durable in SQLite and survives an upgrade of a version `5` file.
- A client-created user and a registered user are never admins.
- The browser stores the value in `AuthUser` and shows it in no control.
- The change adds no runtime dependency.

**Non-Goals:**

- An endpoint that sets or clears `isAdmin`.
- An administrative operation, a permission check, or a role list.
- A visible badge, label, or menu item for an admin user.
- An admin role for an AI user.
- A second user type, such as `admin`.

## Decisions

### D1. `isAdmin` is a required boolean on `User`

`User` gains `readonly isAdmin: boolean`. `CreateUserOptions` gains
`readonly isAdmin?: boolean`, and `createUser` answers `false` when the caller
omits it. The frozen value always holds the field.

Why: one boolean field has one JSON form. A reader needs no `undefined` branch.
An optional field would make absence mean `false` in every consumer.

Alternatives: an optional `isAdmin?: true` that appears only on an admin user
would keep the old JSON for a player. This design rejected it because the reader
then needs two checks for one fact.

### D2. The store keeps `users.is_admin` as `0` or `1`

`SCHEMA_SQL` adds `is_admin INTEGER NOT NULL DEFAULT 0` to `users`. The user
upsert writes `user.isAdmin ? 1 : 0`. The user select statements read `is_admin`.
`readUserRow` maps `0` to `false` and `1` to `true`, and it throws `StorageError`
for any other value.

Why: SQLite has no boolean type. The `INTEGER` column with a default keeps an old
row readable. An explicit check rejects a corrupt value at load.

The in-memory repository stores the `User` value as it is, so it needs no change.

### D3. Schema version `6` adds the column without a drop

`STORAGE_SCHEMA_VERSION` moves from `5` to `6`. `scripts/migrate-db.mjs` adds
`users.is_admin` with `ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL
DEFAULT 0` when the column is missing. The open path creates the current tables
and repairs no table, as before.

Why: the column is additive and every existing user starts as a non-admin. The
rule matches the `password_hash` and `updated` steps.

### D4. No request sets `isAdmin` to `true`

`POST /v1/users` and `POST /v1/auth/register` always create a non-admin. The
server seeds every AI user with `isAdmin` `false`. An operator sets
`users.is_admin = 1` in the data file when one user needs the flag.

Why: the repository has no administrative operation and no operator identity. An
endpoint that accepts the flag would let any caller claim admin. The first such
endpoint belongs to the change that also adds the permission check.

Alternatives: the first registered user could become the admin. This design
rejected it because the rule is hidden, and a data file with two players would
pick one at random. A new body field on `POST /v1/users` would repeat the
privilege escalation risk.

### D5. Every user JSON answer carries `isAdmin`

`UserSchema` adds `isAdmin: z.boolean()`. One schema serves `POST /v1/users`,
`GET /v1/users`, `GET /v1/users/{id}`, `POST /v1/auth/register`,
`POST /v1/auth/login`, and `GET /v1/auth/session`. `CreateUserRequestSchema` gains
no field. Its non-strict parse drops an `isAdmin` key, so the created user stays a
non-admin.

Why: one schema keeps the six answers equal. The OpenAPI document then describes
the field once.

### D6. The browser carries `isAdmin` and shows nothing

`AuthUser` in `apps/pentix-web/src/api/auth.ts` gains `readonly isAdmin: boolean`.
`authUserOf` accepts a boolean or a missing `isAdmin` key, and it answers `false`
for a missing key. Any other value makes the profile invalid. The cached profile
then keeps the value without a new key. No component reads `isAdmin`.

Why: a missing key in a profile from the old build must not drop a valid session.
A profile field that no component reads cannot show a badge by mistake.

## Risks / Trade-offs

- [A corrupt `is_admin` value stops the load] → `readUserRow` throws `StorageError`
  with the user row, so the operator sees the bad row at startup.
- [An old build opens a version `6` file] → the old user select names four
  columns, so it ignores `is_admin` and keeps the rows.
- [A later change trusts a client-supplied flag] → no request field exists now.
  The later change must add the permission check with the write path.
- [The flag is visible in the API but unusable on the page] → that is the scope
  of this change. The UI stays unchanged on purpose.

## Migration Plan

1. Stop the server.
2. Run `npm run backup:server` to write one version `5` copy of the data file.
3. Run `npm run migrate:db` to add `users.is_admin` to the configured data file.
4. Update `SCHEMA_SQL` in `apps/pentix-server/src/storage/sqlite.ts` and start the
   server.
5. Run `npm run test` and `npm run lint`.

A rollback restores the version `5` backup file and the previous build. The old
build reads the backup like any version `5` file.
