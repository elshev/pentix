## ADDED Requirements

### Requirement: A login issues one opaque bearer token

`POST /v1/auth/register` and `POST /v1/auth/login` SHALL each issue one token.
The token SHALL hold `ptx_` followed by `43` base64url characters, which encode
`32` random bytes. The answer SHALL carry the token once, as `token`, beside
`expiresAt` and `user`.

The `auth_tokens` row SHALL hold `id`, `user_id`, `created_at`, and `expires_at`.
The `id` SHALL be the lowercase hex SHA-256 of the token, and the store SHALL hold
no plaintext token. `expiresAt` SHALL be the clock value plus
`AUTH_TOKEN_LIFETIME_DAYS`, which is `730`, written as a UTC date string. The
stored `expires_at` SHALL hold the same UTC date string.

#### Scenario: A register answer carries one token

- **GIVEN** a new name and a valid password
- **WHEN** the client registers
- **THEN** `token` starts with `ptx_`
- **AND** `token` holds `47` characters
- **AND** `expiresAt` holds the UTC date form `YYYY-MM-DDTHH:mm:ss.sssZ`

#### Scenario: Two logins issue two tokens

- **GIVEN** one registered user
- **WHEN** the player logs in from two browsers
- **THEN** the two answers carry different tokens
- **AND** the store holds two rows for that user

#### Scenario: The store holds no plaintext token

- **GIVEN** a token from a login answer
- **WHEN** a test reads the `auth_tokens` table
- **THEN** no `id` value equals the token
- **AND** one `id` value equals the lowercase hex SHA-256 of the token

#### Scenario: The token lives two years

- **GIVEN** a clock value of `2026-12-01T10:00:00.000Z`
- **WHEN** the server issues a token
- **THEN** `expiresAt` is `2028-11-30T10:00:00.000Z`
- **AND** the stored `expires_at` equals that value

### Requirement: A bearer token identifies one user

A protected request SHALL carry `Authorization: Bearer <token>`. The server SHALL
compare the scheme `Bearer` without a case difference, require exactly one space
after it, and accept only a token of the form above. The server SHALL hash the
token with SHA-256, read the `auth_tokens` row, and load the user of `user_id`.

A missing header, another scheme, a malformed value, an unknown token, and an
expired token SHALL each answer `401 Unauthorized` with the message
`Authentication is required.` and the header `WWW-Authenticate: Bearer`. The
server SHALL treat an expired token as unknown and SHALL delete its row. A
request with a valid token SHALL NOT change the `auth_tokens` row.

#### Scenario: A valid token names its user

- **GIVEN** a token issued to the user `Ada`
- **WHEN** a client sends `GET /v1/auth/session` with that token
- **THEN** the answer holds the `user` with the name `Ada`
- **AND** the `auth_tokens` row keeps its `created_at` value

#### Scenario: A malformed header answers 401

- **GIVEN** a running server
- **WHEN** a client sends `Authorization: Basic dXNlcjpwYXNz`, `Bearer`, or
  `Bearer  ptx_abc` on a protected request
- **THEN** the response status is `401`
- **AND** the message is `Authentication is required.`
- **AND** the response carries `WWW-Authenticate: Bearer`

#### Scenario: An unknown token answers 401

- **GIVEN** a token that the store never issued
- **WHEN** a client sends it on a protected request
- **THEN** the response status is `401`

#### Scenario: An expired token answers 401 and leaves the table

- **GIVEN** an `auth_tokens` row whose `expires_at` is before the clock value
- **WHEN** a client sends that token on a protected request
- **THEN** the response status is `401`
- **AND** the store holds no row for that token hash

#### Scenario: The scheme ignores case

- **GIVEN** a valid token
- **WHEN** a client sends `Authorization: bearer <token>`
- **THEN** the server authenticates the request

### Requirement: Logout ends one session

`POST /v1/auth/logout` SHALL require a valid bearer token. It SHALL delete the
`auth_tokens` row of that token and answer `204 No Content` with no body. Another
token of the same user SHALL stay valid.

A repeat logout with the same token SHALL answer `401`, because the row is gone.

#### Scenario: Logout ends the presented token

- **GIVEN** one user with two valid tokens
- **WHEN** the client sends `POST /v1/auth/logout` with the first token
- **THEN** the response status is `204`
- **AND** the first token answers `401` on the next request
- **AND** the second token answers `200` on `GET /v1/auth/session`

#### Scenario: A repeat logout answers 401

- **GIVEN** a token that a logout already deleted
- **WHEN** the client sends `POST /v1/auth/logout` with it again
- **THEN** the response status is `401`
- **AND** the other rows of the table stay

#### Scenario: Logout without a token answers 401

- **GIVEN** a running server
- **WHEN** a client sends `POST /v1/auth/logout` with no `Authorization` header
- **THEN** the response status is `401`

### Requirement: The login throttle refuses ten failures in 15 minutes

The login service SHALL keep one failure window per trimmed name, compared
without a case difference. Each failed login SHALL add one instant to the window
of its name. A name with `10` failures inside `LOGIN_FAILURE_WINDOW_MINUTES`,
which is `15`, SHALL answer `429 Too Many Requests` with the message
`Too many login attempts. Try again later.`. The answer SHALL carry the header
`Retry-After` in whole seconds until the oldest counted failure leaves the
window.

A successful login SHALL clear the window of its name. A register request SHALL
NOT read or change a window. The map SHALL hold at most `1000` names, and an
insert at that size SHALL drop the oldest entry. A restart SHALL clear every
window. The clock SHALL be injected.

#### Scenario: The server refuses the eleventh attempt

- **GIVEN** ten failed logins for the name `Ada` inside 15 minutes
- **WHEN** the client sends an eleventh login for `ada`
- **THEN** the response status is `429`
- **AND** the message is `Too many login attempts. Try again later.`
- **AND** `Retry-After` names a positive whole number of seconds

#### Scenario: The right password clears the window

- **GIVEN** nine failed logins for one name
- **WHEN** the client sends the right password
- **THEN** the response status is `200`
- **AND** the next nine failures start a new window

#### Scenario: An old failure leaves the window

- **GIVEN** one failure at `10:00` and nine failures at `10:01` for one name
- **WHEN** the client sends a login for that name at `10:16`
- **THEN** the failure at `10:00` sits outside the window
- **AND** the response status is `401`, not `429`

#### Scenario: Another name keeps its own window

- **GIVEN** ten failures for the name `Ada`
- **WHEN** the client sends a valid login for the name `Grace`
- **THEN** the response status is `200`

#### Scenario: A full map drops the oldest name

- **GIVEN** a failure map that holds `1000` names
- **WHEN** a failed login adds one more name
- **THEN** the map holds `1000` names
- **AND** the oldest name holds no window

