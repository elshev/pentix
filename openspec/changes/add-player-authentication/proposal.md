## Why

Pentix cannot tell one player from another. The browser sends its own `name` to
`POST /v1/session-imports`, so any visitor can write a human high-score row under
any name. A player also has no account, so a score cannot belong to a person, and
the player cannot find the same name again.

## What Changes

- A `User` gains a password credential. The server stores only a salted `scrypt`
  hash, and no API response carries it.
- `PentixServer` gains four REST operations: register, login, logout, and read of
  the current authentication session.
- An authentication session is an opaque bearer token with a two-year life. The
  server stores only its SHA-256 hash, so a copied data file holds no usable
  token.
- The SQLite store gains a `users.password_hash` column and an `auth_tokens`
  table. Schema version `3` adds both without a drop, so every user, game,
  session, and high-score row survives the upgrade.
- **BREAKING** `POST /v1/session-imports` requires a bearer token and takes the
  player from that token. The body loses its `name` field. A guest browser sends
  no import, so a guest game writes no high-score row.
- The Pentix header shows `Register` and `Log in` for a guest, and the player name
  with `Log out` for a signed-in player. Both forms live in one dialog.
- The browser keeps the token in `localStorage`, so a player stays signed in for
  years across reloads and browser restarts. The page validates the token on load
  and drops it on `401`.
- A guest can play every mode, but the game-over screen offers a sign-in prompt
  instead of an import, and the current-player row shows the guest name.
- Failed logins are throttled, so one name cannot be guessed without limit.
- External identity providers (Google, Apple, GitHub, Yandex) are out of scope for
  this change. The `design.md` record lists what each provider needs, and the
  answer to the operator question sits in the change summary.

### Capability order

The capabilities build on each other. The order below is also the order of the
`tasks.md` phases and the order in which the spec deltas read.

1. `user-credentials` — the password credential and its hash. Nothing else can
   check a password before this contract exists.
2. `storage-repositories` (modified) — the `password_hash` column, the
   `auth_tokens` table, and the version `3` migration. The credential and the
   token need a durable home.
3. `auth-sessions` — token issue, validation, expiry, revocation, and the login
   throttle. This uses the credential and the token store.
4. `auth-api` — the four REST operations and their status codes. This uses the
   authentication session service.
5. `user-management` (modified) — registration creates a user with a credential,
   and a credential-less user cannot log in.
6. `session-import` (modified) — the bearer token becomes the only source of the
   player identity. This is the breaking edge for the browser.
7. `high-scores` (modified) — a row carries the authenticated player, and a guest
   game submits nothing.
8. `high-score-panel` (modified) — the current-player row carries the signed-in
   name, or the guest name.
9. `web-auth` — the header controls, the dialog, the token storage, the load-time
   validation, and the guest mode.
10. `api-reference` (modified) — the OpenAPI document lists the new operations
    and the changed import body.

A later change can add external identity providers on top of `auth-sessions`
without a second credential model.


## Capabilities

### New Capabilities

- `user-credentials`: the password rule of a `User`, the salted `scrypt` hash, the
  constant-time check, and the rule that no response and no log carries the hash
  or the password.
- `auth-sessions`: the opaque bearer token, its two-year life, its stored hash,
  the validation of one request, the logout revocation, and the failed-login
  throttle.
- `auth-api`: `POST /v1/auth/register`, `POST /v1/auth/login`,
  `POST /v1/auth/logout`, and `GET /v1/auth/session` with their request bodies,
  status codes, and the `Authorization` header rule.
- `web-auth`: the header controls, the register and login dialog, the
  `localStorage` token, the load-time validation, and the guest play rule.

### Modified Capabilities

- `user-management`: registration writes the credential, `POST /v1/users` keeps
  its contract but creates a user that cannot log in, and the user JSON stays free
  of credential fields.
- `storage-repositories`: the `password_hash` column, the `auth_tokens` table, the
  credential and token repositories, and the additive schema version `3`
  migration.
- `session-import`: the required bearer token, the removed `name` field, the
  player from the token, and `401` for a missing or invalid token.
- `high-scores`: only an authenticated session enters the human table, and the row
  carries the authenticated user.
- `high-score-panel`: the current-player row carries the signed-in name, or the
  guest name when no token is active.
- `api-reference`: the document lists the four authentication operations and the
  new import body, and the contract test covers them.
- `browser-gameplay`: the global game key listener keeps every key that a text
  field owns, so a digit, a letter, and `Enter` reach the dialog field.

## Impact

- `packages/pentix-core/src/`: a credential type and its validation beside `User`.
- `apps/pentix-server/src/`: a new `auth.ts` and `credentials.ts`, the four route
  declarations and schemas, the storage bundle, the lifecycle, and the session
  import.
- `apps/pentix-web/src/`: a new `auth/` folder with the header controls, the
  dialog, the token store, and the hooks; `App.tsx`, `Game.tsx`,
  `useSessionImport.ts`, and `gameReducer.ts` change.
- `apps/pentix-web/src/App.css`: header, dialog, and form styles.
- `tests/pentix-core.test.mjs`, `tests/pentix-server.test.mjs`, and
  `tests/pentix-web.test.mjs`: new cases and the changed import contract.
- `README.md`, `docs/foundation.md`, `GLOSSARY.md`, and
  `docs/decisions/README.md`: the new terms, the standing rules, and one index row
  after the archive.
- Dependencies: none. `node:crypto` supplies `scrypt`, `randomBytes`,
  `createHash`, and `timingSafeEqual`.
- Affected teams: the server API owner, the browser client owner, the storage
  owner, QA for the three test files, and the documentation owner.

## Rollback plan

1. Run `npm run backup:server` before the deploy, so a version `2` copy of the
   data file exists.
2. Revert the change commit and rebuild. The old build reads a version `3` file as
   a file at or above its own version, so it keeps every user, game, session, and
   high-score row.
3. The `password_hash` column and the `auth_tokens` table stay in the file. The
   old build never reads them, and they harm no query.
4. If a row must not stay, restore the pre-deploy backup file and restart the
   server. A token in browser storage then answers `401`, and the page drops it.
5. The browser client of the reverted build sends `name` again, so the import
   contract matches the reverted server.
