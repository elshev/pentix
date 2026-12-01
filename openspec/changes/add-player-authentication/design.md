# Design: Player authentication

## Context

`pentix-core` defines `User` with an `id`, a `name`, a `type`, and an optional
`engineId`. It carries no secret. `PentixServer` creates a user through
`POST /v1/users`, and it creates one on demand inside
`apps/pentix-server/src/session-imports.ts` through
`findOrCreateHumanUser(name)`. The browser sends its own `PLAYER_NAME` in the
import body, so the server trusts the client for the player identity.

The browser plays the game locally. It sends one `POST /v1/session-imports` when
a player session reaches `game-over`. The server replays the log, stores the game
and the session, and submits a human high-score row.

The SQLite store is at schema version `2`. `STORAGE_SCHEMA_VERSION` in
`apps/pentix-server/src/storage/sqlite.ts` drops `games`, `game_sessions`, and
`high_scores` for a file below version `2`, and it keeps every `users` row.

The browser and the server share one origin. `apps/pentix-web/vite.config.ts`
proxies `/v1` in development, and a production build uses one origin. The server
sets no CORS header, and this change does not add one.

Stakeholders are the player, the operator of the one server, the server API
owner, the browser client owner, and QA.

## Goals / Non-Goals

**Goals:**

- A player registers with a unique name and a password, logs in, and logs out.
- One authentication session lasts years without a new login.
- Only an authenticated player writes a human high-score row.
- A guest plays every mode and writes no record.
- The Pentix header carries the registration, login, and logout controls.
- The change adds no runtime dependency.
- A data file upgraded to this build keeps every existing row.

**Non-Goals:**

- External identity providers: Google, Apple, GitHub, and Yandex.
- Password reset, password change, and an email address on the user.
- Email verification, multi-factor authentication, roles, and account deletion.
- A device list or a session management page for the player.
- A login throttle that survives a server restart.
- A CORS rule, because both applications share one origin.
- A separate guest user row. A guest holds no server user.

## Decisions

### D1. The credential lives in the `users` row

`users` gains `password_hash TEXT`. The column is nullable, because an AI user and
a legacy human user have no password. A non-null value is the one credential of
that user.

Why: the credential belongs to exactly one user, so a second table adds a join
and an orphan risk without a benefit. A nullable column also keeps the existing
`User` rows readable.

Alternatives: a `user_credentials` table with a one-to-one row would separate the
secret from the profile. This design rejected it because every read of a
credential already knows the user id, and one table keeps the migration smaller.

### D2. `node:crypto` `scrypt` hashes the password

`apps/pentix-server/src/credentials.ts` SHALL provide two functions:

- `createPasswordHash(password)` returns a string of the form
  `scrypt$<N>$<r>$<p>$<salt>$<key>`. The salt holds `16` random bytes and the key
  holds `64` bytes. Both values are base64url. The parameters are `N` `16384`, `r`
  `8`, and `p` `1`.
- `verifyPassword(password, storedHash)` parses the stored form, hashes the
  password with the stored salt and parameters, and compares with
  `timingSafeEqual`.

Both calls use the asynchronous `scrypt` function, so a login never blocks the
event loop for the whole hash time. A stored value outside the form, with an
unsupported parameter, or with a wrong key length SHALL fail the check and SHALL
NOT throw to the caller. A user with no credential always fails the check.

Why: `node:crypto` ships with Node.js, so the change adds no dependency and no
native build step. `scrypt` is memory-hard, unlike a plain SHA-256 hash.

Alternatives: `argon2` and `bcrypt` are stronger choices for a new design, but
each one adds a native dependency. A plain hash is too weak. PBKDF2 is available
in the same module, and it is the fallback if `scrypt` ever proves too costly.

### D3. An authentication session is an opaque bearer token

The token is `ptx_` followed by `32` random bytes in base64url, which is `43`
characters. The server sends the token once, in the register or login answer. It
stores only `sha256(token)` as the primary key of the `auth_tokens` row.

Why: an opaque value needs no signing key in the app settings, and a database
copy holds no usable token. A row also makes logout a delete, and it lets the
server revoke one session without a key rotation.

Alternatives: a JWT with `HS256` needs one secret in the settings file, and it
needs a revocation list for logout. A cookie session needs CORS credentials and a
CSRF rule, and the client and the server would no longer share one simple
contract.

### D4. One token lives `730` days

`AUTH_TOKEN_LIFETIME_DAYS` SHALL be `730`, which is two years. Register and login
issue a token with `expiresAt` equal to the clock value plus that span, written as
a UTC date string. Validation rejects a token at or past `expiresAt`, deletes that
row, and answers `401`.

Why: the product asks the page to keep the player signed in for years. A shorter
span would ask for the password again inside the product lifetime.

Alternatives: a one-year token with a refresh endpoint adds a second operation and
a rotation rule. A sliding expiry writes the table on every request. Both add work
for a small gain on a single-server game.

### D5. A user holds one token per signed-in browser

Register and login insert one `auth_tokens` row. Two browsers of one player hold
two rows. `POST /v1/auth/logout` deletes the row of the token in the request and
answers `204`. A second logout with the same token answers `401`, because the row
is gone. The store deletes every expired row at startup.

Why: one row per browser lets the player end one session without ending the other.
A startup sweep keeps the table from growing past the number of active sessions.

Alternatives: a single token per user would log out every browser on one logout. A
`revoked_at` column would keep the history, and it costs a filter on every
validation.

### D6. Schema version `3` adds the column and the table without a drop

`STORAGE_SCHEMA_VERSION` becomes `3`. An open of a file below version `2` SHALL
keep its current reset of `games`, `game_sessions`, and `high_scores`. The
migration to version `3` SHALL only run two additive steps:

1. `ALTER TABLE users ADD COLUMN password_hash TEXT`.
2. `CREATE TABLE IF NOT EXISTS auth_tokens (...)`.

A file that already reports version `2` or `3` SHALL keep every row. The store
writes version `3` after the steps.

Why: authentication is additive, so a drop would destroy player history for no
reason. The guarded `addMissingColumns` helper already exists for this shape.

Alternatives: a version `3` reset would be simpler, and it would delete every game
and score. A separate migration tool would move the logic out of the one store
module that owns the schema.

### D7. The login throttle is an in-memory window per name

`apps/pentix-server/src/auth.ts` SHALL keep a map from the lowercased trimmed name
to its recent failure instants. Ten failures inside `15` minutes SHALL answer
`429 Too Many Requests` with the message
`Too many login attempts. Try again later.` and a `Retry-After` value in seconds.
A successful login clears the entry. The map SHALL hold at most `1000` names, and
it SHALL drop the oldest entry when it is full. The clock SHALL be injected, as
the rest of the server does.

Why: a login endpoint without a limit allows a name to be guessed without end. The
window is cheap, and a restart is an operator action rather than an attacker
action.

Alternatives: a table would survive a restart, and it adds a write per failure. A
per-IP limit alone misses one attacker with many addresses. This design uses the
name, because the name is the value that an attacker targets.

### D8. Four authentication operations, and register logs the player in

- `POST /v1/auth/register` with `{ name, password }` answers `201` with
  `{ token, expiresAt, user }`. It creates the user, stores the credential, and
  issues one token. A duplicate name answers `409`, as `POST /v1/users` does.
- `POST /v1/auth/login` with `{ name, password }` answers `200` with the same
  body.
- `POST /v1/auth/logout` with a bearer token answers `204` and no body.
- `GET /v1/auth/session` with a bearer token answers `200` with
  `{ user, expiresAt }`.

The name SHALL hold `1` to `40` characters after a trim, and the name rule SHALL
match the import name rule. The password SHALL hold `8` to `256` characters, and
the server SHALL NOT trim it. A wrong name and a wrong password SHALL answer the
same `401` with the message `Name or password is incorrect.`, so the answer does
not state which users exist. A missing or malformed `Authorization` header SHALL
answer `401` with the message `Authentication is required.`.

Why: one register call that returns a token saves the client a second request. One
error message for both failures keeps the answer from listing the user names.

Alternatives: separate `401` messages would help the player, and they would also
help an attacker. A `POST /v1/auth/sessions` path would read as a resource, and
`/auth/login` is the plainer operation name.

### D9. The import takes the player from the token

`POST /v1/session-imports` SHALL require the bearer token. The body loses `name`,
and the schema stays strict, so a body with `name` answers `400`. The route
resolves the token to a retained human user and passes that user to
`importFinishedSession`. The repository writes the row with that user id, name,
and type. A token of an AI user answers `403 Forbidden`, because an AI user never
plays a browser session.

Why: this is the only edge that can attribute a score. A body name would restore
the spoof that this change removes.

Alternatives: keep `name` as an optional field and prefer the token user would
leave a second source of truth. An optional token would keep guest imports, and a
guest import is exactly the row that the product forbids.

### D10. The browser keeps one token in `localStorage`

`apps/pentix-web/src/auth/authStore.ts` SHALL read and write the key
`pentix.auth.token` in `localStorage`. A read at page start SHALL restore the
token, and the page SHALL call `GET /v1/auth/session` once to validate it. A `200`
answer signs the player in, and a `401` answer deletes the stored token and leaves
the page a guest. A network failure SHALL keep the token and SHALL leave the state
unknown until the next load, so one offline start does not end a two-year session.

The header SHALL show one `Log in` button while no token is valid, and it SHALL
carry the primary style of the header. It SHALL show the user name and one
`Log out` button while a token is valid, and that button SHALL carry the
secondary style. Both forms SHALL live in one dialog, with one switch between
them. The switch that opens the register form SHALL render `1.2` times the font
size of the switch that opens the login form. The dialog SHALL hold a name field,
a password field, a second password field in register mode, a submit button, a
cancel button, and one paragraph with `role="alert"` for a failure. `Escape` and
the cancel button SHALL close it without a request.

Why: `localStorage` survives a reload, a tab close, and a browser restart, which
the product asks for. The token travels in a header, so a cross-site request
carries no credential and the page needs no CSRF token.

Alternatives: `sessionStorage` ends at the tab close. A cookie needs `SameSite`,
CORS credentials, and a CSRF rule. IndexedDB adds an asynchronous read at start
for no gain on one small value.

### D11. A guest plays, and a guest game writes nothing

`useSessionImport` SHALL send nothing while the page holds no token. The game-over
overlay SHALL show `Sign in to save your score` with a `Log in` button for a
guest. The current-player row name SHALL be the signed-in user name, or
`PLAYER_NAME` for a guest. The row keeps the ` (you)` suffix and `aria-current`.

Why: the import is the only write that creates a human score row, so a guest with
no import cannot fill the table by another path. The guest still sees where the
score would rank, which keeps the panel useful.

Alternatives: keep the guest import with a null user would create a row without an
owner. Send the import and let the server answer `401` would log a warning on
every guest game.

### D12. Log records carry no secret

The server SHALL write `User registered`, `Login succeeded`, `Login failed`,
`Logout`, and `Authentication failed` records. A record MAY carry the user id and
the request correlation id. A record SHALL NOT carry the password, the token, or
the stored hash. The browser SHALL write `Auth session restored`, `Signed in`, and
`Signed out` records with no token value.

Why: `pino` writes the records to files that outlive the request, and a token in a
file is a valid two-year credential.

### D13. An external identity provider is a later change

This change keeps one local credential. A later change can add
`user_identities(provider, subject, user_id)` and one callback operation per
provider, and it can keep the same token contract.

The operator question has a short answer: yes, every provider needs work outside
this repository. The list below states the work.

| Provider | Operator work before code |
| --- | --- |
| Google | A Google Cloud project, an OAuth consent screen with a privacy policy URL, and an OAuth client of type Web with the exact redirect URI. A test user list applies while the consent screen is in testing. A sensitive scope can need a Google review. |
| GitHub | One OAuth App or GitHub App with its callback URL, a client id, and a client secret. A verified email needs the `user:email` scope, and the profile email can be null. |
| Yandex | One OAuth application in the Yandex developer console with its callback URI and scope list, a client id, and a client secret. |
| Apple | An Apple Developer Program membership, a Services ID, a Team ID, a Key ID, and a `.p8` private key. The redirect URI must be a registered return URL. Apple sends the name only on the first authorization, and the email can be a private relay address. |

Every provider also needs one shared redirect URI on a public HTTPS host for
production, one client secret in the server settings or in the environment, and
one account-linking rule for a name that already exists. This change covers none of
that work.

### D14. A text field owns its keys, and register asks twice

`useKeyboardControls` listens on `window`, and `mapKeyToAction` maps digits, `p`,
`r`, `q`, `n`, `z`, arrows, `+`, `-`, and `Enter`. That listener called
`preventDefault` on every mapped key, so a digit typed into the password field
became a starting level instead of a character. The listener now returns before
it maps a key whose target is an `input`, a `textarea`, a `select`, or an
element with `isContentEditable`. The pure rule is
`isTextEntryTarget(tagName, isContentEditable)` in `keyMap.ts`.

The register form also asks for the password twice. `authFormProblem(mode,
values)` in `apps/pentix-web/src/auth/authForm.ts` returns `empty`, `mismatch`,
or `undefined`, so the dialog sends no request on an empty field or on a
mismatched pair, and a test reads the same rule.

Why: a global game listener must never own the keystrokes of a form. The second
password field catches a typo before a new account is written, and the server
cannot report that typo because it never sees the first value.

Alternatives: a listener on the game section would miss the page shortcuts. A
check on `document.activeElement` reads the same rule less directly. A server
confirmation field would send the password twice over the wire for no gain.

## Sequence diagrams

### Registration

```mermaid
sequenceDiagram
  actor P as Player
  participant W as Browser
  participant S as PentixServer
  participant D as SQLite

  P->>W: Open Register and submit the name and the password
  W->>S: POST /v1/auth/register { name, password }
  S->>S: Validate the name and the password rules
  S->>D: Load the users and check the name without a case difference
  D-->>S: Users
  S->>S: createPasswordHash(password)
  S->>D: INSERT users (id, name, type, password_hash)
  S->>S: Issue a ptx_ token and compute sha256
  S->>D: INSERT auth_tokens (id, user_id, expires_at)
  S-->>W: 201 { token, expiresAt, user }
  W->>W: Store the token in localStorage
  W-->>P: The header shows the name and Log out
```

### Login with the throttle

```mermaid
sequenceDiagram
  actor P as Player
  participant W as Browser
  participant S as PentixServer
  participant D as SQLite

  P->>W: Submit the name and the password
  W->>S: POST /v1/auth/login { name, password }
  S->>S: Read the failure window of the name
  alt The window holds 10 failures
    S-->>W: 429 with Retry-After
  else The window has room
    S->>D: Read the user and the password_hash of the name
    S->>S: verifyPassword(password, hash)
    alt The check fails
      S->>S: Add one failure instant
      S-->>W: 401 Name or password is incorrect.
    else The check passes
      S->>S: Clear the failure window
      S->>D: INSERT auth_tokens
      S-->>W: 200 { token, expiresAt, user }
    end
  end
```

### An authenticated game-over import

```mermaid
sequenceDiagram
  participant W as Browser
  participant S as PentixServer
  participant D as SQLite
  participant H as HighScoreService

  W->>W: The player session reaches game-over
  alt The page holds a token
    W->>S: POST /v1/session-imports with Authorization: Bearer ptx_...
    S->>S: sha256(token), then read auth_tokens
    alt The row is absent or expired
      S-->>W: 401 Authentication is required.
      W->>W: Delete the token and show the sign-in prompt
    else The row is valid and names a human user
      S->>S: Replay the log, then store the game and the session
      S->>H: submit({ sessionId, userId, name, type, score })
      H->>D: INSERT high_scores
      S-->>W: 201 { sessionId, score, clearedLines, blocks }
    end
  else The page is a guest
    W->>W: Send nothing
  end
```

### Page load and logout

```mermaid
sequenceDiagram
  participant W as Browser
  participant L as localStorage
  participant S as PentixServer

  W->>L: Read pentix.auth.token
  alt A token is stored
    W->>S: GET /v1/auth/session with the token
    alt The answer is 200
      S-->>W: { user, expiresAt }
      W->>W: Show the name and Log out
    else The answer is 401
      W->>L: Remove the token
      W->>W: Show Register and Log in
    end
  else No token is stored
    W->>W: Show Register and Log in
  end
  W->>S: POST /v1/auth/logout with the token
  S-->>W: 204
  W->>L: Remove the token
```

## Risks / Trade-offs

| Risk | Mitigation |
| --- | --- |
| A script on the page reads the token from `localStorage` | The page loads no third-party script. Sentry sends data out and reads no storage. Logout deletes the row, so a stolen token has one end. A Content Security Policy is a later hardening step. |
| A guessed password on one name | `scrypt` cost, the 10-failure window, and one answer for both failures. |
| `scrypt` costs `16` MiB and time per call | The call is asynchronous, a token check costs one SHA-256, and a player logs in once per two years. |
| A copied data file holds the credential hashes | The hashes carry a per-user salt, and the file is an operator file with a backup rule. |
| An open tab of the old client breaks at game over | The old client gets `401`, writes one warning, and keeps the page. A reload loads the new build. |
| An attacker fills the failure map | The map drops the oldest entry at `1000` names. |
| A version `3` file meets an older build | The older build reads its version as at or above `2`, so no table drops. The token table stays unread. |
| A guest loses a good score | The game-over overlay states the rule before the player leaves the screen. |

## Migration Plan

1. Build the core package and the server.
2. Run `npm run backup:server`, so a version `2` copy of the data file exists.
3. Stop the server, deploy the new server build, and start it. The open adds
   `users.password_hash`, creates `auth_tokens`, and writes version `3`.
4. Deploy the new browser build on the same origin.
5. Check `POST /v1/auth/register` on a test name, then `GET /v1/auth/session`,
   then one finished game with that token.
6. Roll back by reverting the commit and restoring the backup, as the proposal
   states.

## Open Questions

- Should a player be able to change the password? This change has no operation for
  it, because there is no email address for a reset. A later change can add one
  authenticated change operation.
- Should `POST /v1/users` stay public? It stays for the demo tooling and the API
  reference examples, and it creates a user that cannot log in.
- Should the high-score row keep the user name snapshot or follow a renamed user?
  The table keeps the snapshot, as it does today.





