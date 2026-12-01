# Tasks: Player authentication

## 1. Credential primitive

- [x] 1.1 Add `apps/pentix-server/src/credentials.ts` with `createPasswordHash`,
  `verifyPassword`, the shared `PASSWORD_MIN_LENGTH` (`8`) and
  `PASSWORD_MAX_LENGTH` (`256`) from `packages/pentix-core/src/auth-token.ts`,
  and the `scrypt$N$r$p$salt$key` form.
- [x] 1.2 Use the asynchronous `scrypt` from `node:crypto`, a `16`-byte random
  salt, a `64`-byte key, and `timingSafeEqual` for the compare.
- [x] 1.3 Make `verifyPassword` return `false` for a malformed value, an unknown
  parameter, a wrong key length, and a missing hash, and never throw.
- [x] 1.4 Add `tests/pentix-server.test.mjs` cases for two different hashes of one
  password, the right password, a wrong password, a malformed value, and a
  missing credential.

## 2. Storage and schema version 3

- [x] 2.1 Add `password_hash TEXT` to the `users` table in the `SCHEMA_SQL` of
  `apps/pentix-server/src/storage/sqlite.ts` and to `USER_MIGRATION_COLUMNS`.
- [x] 2.2 Add the `auth_tokens` table with `id TEXT PRIMARY KEY`, `user_id`,
  `created_at`, and `expires_at`, plus one index on `expires_at`.
- [x] 2.3 Raise `STORAGE_SCHEMA_VERSION` to `3` and keep the reset of `games`,
  `game_sessions`, and `high_scores` for a file below version `2` only.
- [x] 2.4 Add `CredentialRepository` and `AuthTokenRepository` to
  `apps/pentix-server/src/storage/repositories.ts` and to `PentixStorage`.
- [x] 2.5 Store `password_hash` on the user row in the SQLite `users` read and
  write paths, and expose it only through the credential repository.
- [x] 2.6 Implement both repositories in `apps/pentix-server/src/storage/sqlite.ts`
  and `apps/pentix-server/src/storage/memory.ts`.
- [x] 2.7 Delete every expired `auth_tokens` row during the storage open.
- [x] 2.8 Add `tests/pentix-server.test.mjs` cases for the version `2` upgrade,
  the version `1` reset, a repeated open, a credential round trip, a token round
  trip, and the token sweep.

## 3. Authentication session service

- [x] 3.1 Add `apps/pentix-server/src/auth.ts` with `AUTH_TOKEN_LIFETIME_DAYS`
  (`730`), `AUTH_TOKEN_PREFIX` (`ptx_`), `LOGIN_FAILURE_LIMIT` (`10`), and
  `LOGIN_FAILURE_WINDOW_MINUTES` (`15`).
- [x] 3.2 Add `createAuthToken()` for `ptx_` plus `32` random bytes in base64url
  and `hashAuthToken()` for the hex SHA-256 value.
- [x] 3.3 Add `Authenticator` with `resolve(header)` that parses `Bearer`, reads
  the token row, rejects an expired row, and returns the retained user.
- [x] 3.4 Add the failure window map with `1000` names, the oldest-entry drop, the
  `Retry-After` value in whole seconds, and the injected clock.
- [x] 3.5 Add `tests/pentix-server.test.mjs` cases for the token form, the
  `730`-day expiry, the scheme compare, the `401` answers, the `15`-minute
  window, the clear on success, and the map cap.

## 4. Authentication API

- [x] 4.1 Add `RegisterRequestSchema`, `LoginRequestSchema`, `AuthSessionSchema`,
  and `AuthUserSchema` to `apps/pentix-server/src/api/schemas.ts`, with a strict
  body and no credential field.
- [x] 4.2 Declare the four routes in `apps/pentix-server/src/api/routes.ts` under
  the `Authentication` tag, including the `authorization` header and the `401`
  and `429` responses with `WWW-Authenticate: Bearer`.
- [x] 4.3 Implement register: name trim, `1` to `40` characters, case-insensitive
  unique name, one user row, one credential write, one token, and `201`.
- [x] 4.4 Implement login: the failure window, the shared `401` message
  `Name or password is incorrect.`, the cleared window, and one token.
- [x] 4.5 Implement logout and the session read through `Authenticator`, and
  answer `204` and `200` with no token value.
- [x] 4.6 Map `429` in `HttpStatus` and `apps/pentix-server/src/http.ts`.
- [x] 4.7 Wire the service into `apps/pentix-server/src/server.ts` and pass it to
  `buildPentixRoutes`.
- [x] 4.8 Add the five log records through the server logger with no secret.
- [x] 4.9 Add `tests/pentix-server.test.mjs` cases for register `201`, `400`,
  `409`, and `415`, login `200`, `401`, and `429`, logout `204` and `401`, the
  session read, and the OpenAPI contract set.

## 5. User management rules

- [x] 5.1 Keep `POST /v1/users` unchanged and let it create a user with a null
  credential.
- [x] 5.2 Make login fail for an AI user and for a user without a credential.
- [x] 5.3 Add `tests/pentix-server.test.mjs` cases for a listed user without a
  credential field, a created user that cannot log in, and an AI user that cannot
  log in.

## 6. Session import under a token

- [x] 6.1 Remove `name` from `SessionImportRequestSchema` and add the required
  `authorization` header to the route declaration.
- [x] 6.2 Resolve the token in the import handler, answer `401` for a missing or
  invalid token, and answer `403` for an AI user.
- [x] 6.3 Change `importFinishedSession` to take the resolved user and to drop
  `findOrCreateHumanUser` from the path.
- [x] 6.4 Add the `401`, `403`, and `201` responses to the route declaration.
- [x] 6.5 Update the import, session, and high-score cases of
  `tests/pentix-server.test.mjs` to send a token and to expect no `name`.

## 7. High-score attribution

- [x] 7.1 Keep the imported row on the token user id, name, and type, and add a
  case that a guest request writes no row.
- [x] 7.2 Add a `tests/pentix-server.test.mjs` case that a browser import adds no
  AI row and that the AI table keeps its demo rows.
- [x] 7.3 Add a case that a repeated import of one body still stores one session
  per request and one row per session.

## 8. Browser auth state and header

- [x] 8.1 Add `apps/pentix-web/src/api/auth.ts` with `register`, `login`,
  `logout`, and `readSession` calls that carry the bearer header.
- [x] 8.2 Add `authRegisterEndpoint(origin)`, `authLoginEndpoint(origin)`,
  `authLogoutEndpoint(origin)`, and `authSessionEndpoint(origin)` to
  `apps/pentix-web/src/api/endpoint.ts`, so the origin rule stays in one module.
- [x] 8.3 Add `apps/pentix-web/src/auth/authStore.ts` for the key
  `pentix.auth.token` in `localStorage`.
- [x] 8.4 Add `apps/pentix-web/src/auth/useAuth.ts` with the states `guest`,
  `restoring`, and `signed-in`, one session read at start, the drop on `401`, and
  the keep on a network failure.
- [x] 8.5 Add `apps/pentix-web/src/auth/AuthDialog.tsx` with the name field, the
  password field, the mode switch, the alert paragraph, `Escape`, and the focus
  move.
- [x] 8.6 Add `apps/pentix-web/src/auth/AuthControls.tsx` with `Register`,
  `Log in`, the user name, and `Log out`.
- [x] 8.7 Render the controls in the `header` of `apps/pentix-web/src/App.tsx`
  and pass the auth state to `Game`.
- [x] 8.8 Add the header, dialog, and form styles to
  `apps/pentix-web/src/App.css`.
- [x] 8.9 Add the client log records `Auth session restored`, `Signed in`, and
  `Signed out` with no token value.

## 9. Guest play and the current-player row

- [x] 9.1 Pass the token into `apps/pentix-web/src/games/pentix/useSessionImport.ts`
  and send no import without a token.
- [x] 9.2 Drop the stored token on a `401` import answer and show the guest
  controls.
- [x] 9.3 Add the `Sign in to save your score` prompt and its `Log in` button to
  the game-over overlay in `apps/pentix-web/src/games/pentix/Game.tsx`.
- [x] 9.4 Set the current-player row name to the signed-in user name, or
  `PLAYER_NAME` for a guest.
- [x] 9.5 Add `tests/pentix-web.test.mjs` cases for the guest header, the
  signed-in header, the dialog submit, the `401` alert, the stored token restore,
  the dropped token, the guest import skip, the token header, and the two current
  row names.

## 10. Documentation

- [x] 10.1 Add the terms `Password credential`, `Authentication session`,
  `Bearer token`, and `Guest` to `GLOSSARY.md`, and correct the `User` entry.
- [x] 10.2 Add the four operations and the new import contract to `README.md`.
- [x] 10.3 Add the authentication section to `docs/foundation.md`.
- [ ] 10.4 After `openspec archive`, add the row of this change to
  `docs/decisions/README.md`.

## 11. Verification

- [x] 11.1 Run `npm run build` and fix every TypeScript error.
- [x] 11.2 Run `npm run lint` and fix every finding.
- [x] 11.3 Run `npm test` and confirm the three test files pass.
- [ ] 11.4 Run the server, register one name, reload the page, finish one game,
  and confirm one human row.
- [x] 11.5 Play one guest game and confirm the human table keeps its row count.
- [x] 11.6 Run `python .cline/skills/asd-ste100/scripts/ste-lint.py` on each new
  spec file and on the changed documentation.

## 12. Follow-up fixes after review

- [x] 12.1 Keep every key that a text field owns out of the game listener:
  `isTextEntryTarget` in `keyMap.ts` and the guard in `useKeyboardControls`.
  A digit, a letter, a space, an arrow, and `Enter` now reach the dialog field.
- [x] 12.2 Add the `Repeat password` field to the register form, with
  `authFormProblem` as the one rule for an empty field and a mismatched pair.
- [x] 12.3 Add the `web-auth` and `browser-gameplay` spec deltas and the design
  record `D14` for both fixes.
- [x] 12.4 Add `tests/pentix-web.test.mjs` cases for the field guard and the
  repeat-password rule.
- [x] 12.5 Show one primary `Log in` button in the header, and keep the switch to
  the register form inside the dialog at `1.2` times the login switch size.

