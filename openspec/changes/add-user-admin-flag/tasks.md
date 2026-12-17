## 1. Shared user value

- [ ] 1.1 Add `readonly isAdmin: boolean` to `User` and an optional
  `readonly isAdmin?: boolean` to `CreateUserOptions` in
  `packages/pentix-core/src/user.ts`.
- [ ] 1.2 Make `createUser` answer `false` for an omitted `isAdmin`, and reject a
  non-boolean value with `User isAdmin must be a boolean.`.

## 2. Server user schema

- [ ] 2.1 Add `isAdmin: z.boolean()` to `UserSchema` in
  `apps/pentix-server/src/api/schemas.ts`. Keep `CreateUserRequestSchema` as it
  is, so the create body accepts no `isAdmin` field.
- [ ] 2.2 Confirm that `POST /v1/users`, `GET /v1/users`, `GET /v1/users/{id}`,
  `POST /v1/auth/register`, `POST /v1/auth/login`, and `GET /v1/auth/session`
  answer through `UserSchema`, and that the seeded AI users stay non-admins.

## 3. SQLite storage

- [ ] 3.1 Add `is_admin INTEGER NOT NULL DEFAULT 0` to the `users` table of
  `SCHEMA_SQL`, and set `STORAGE_SCHEMA_VERSION` to `6` in
  `apps/pentix-server/src/storage/sqlite.ts`.
- [ ] 3.2 Add `is_admin` to `UserRow`, both user select statements, and the user
  upsert. Write `user.isAdmin ? 1 : 0` in `writeUserRow`.
- [ ] 3.3 Map `0` to `false` and `1` to `true` in `readUserRow`, and throw a
  `StorageError` for any other value.
- [ ] 3.4 Confirm that the in-memory repository in
  `apps/pentix-server/src/storage/memory.ts` stores the `isAdmin` field without an
  edit.

## 4. Migration script

- [ ] 4.1 Add the `users.is_admin` step to `scripts/migrate-db.mjs` with
  `ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0`, and add the
  column name to the `added` report.

## 5. Browser client

- [ ] 5.1 Add `readonly isAdmin: boolean` to `AuthUser` in
  `apps/pentix-web/src/api/auth.ts`.
- [ ] 5.2 Teach `authUserOf` in `apps/pentix-web/src/auth/authStore.ts` to read
  `isAdmin`. Answer `false` for a missing key, and answer no profile for a
  non-boolean value.
- [ ] 5.3 Confirm that no component, CSS rule, or text reads `isAdmin`, so the
  header, the dialog, and the game screen stay unchanged.

## 6. Tests

- [ ] 6.1 Cover `createUser` in `tests/pentix-core.test.mjs`: the default `false`,
  an explicit `true`, and a non-boolean rejection.
- [ ] 6.2 Cover `tests/pentix-server.test.mjs`: `isAdmin` on the create, list, and
  fetch answers; a create body with `isAdmin` `true`; and the register, login, and
  session answers.
- [ ] 6.3 Cover `tests/pentix-database.test.mjs`: a round trip of `isAdmin` `true`,
  a bad `is_admin` value, schema version `6`, and the migration of a version `5`
  file.
- [ ] 6.4 Cover `tests/pentix-web.test.mjs`: an accepted profile with `isAdmin`
  `true`, a profile without the key, and a profile with a non-boolean value.

## 7. Documentation and validation

- [ ] 7.1 Add the admin flag term to `GLOSSARY.md`.
- [ ] 7.2 Update `README.md` and `docs/foundation.md`: the user row text, the user
  JSON field list, and the schema version `6`.
- [ ] 7.3 Add one row to `docs/decisions/README.md` after `openspec archive`.
- [ ] 7.4 Run `npm run test`, `npm run lint`, and
  `powershell -NoProfile -File scripts\ste-lint.ps1 -Change add-user-admin-flag`.
