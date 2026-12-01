## ADDED Requirements

### Requirement: Register creates a user and signs it in

`POST /v1/auth/register` SHALL accept a JSON object body with `name` and
`password` and no other key. The `name` SHALL hold `1` to `40` characters after a
trim. The `password` SHALL follow the password rule. The operation SHALL create
one human user with a UUIDv7 id, store the password hash, and issue one
authentication session.

A valid body SHALL answer `201 Created` with `token`, `expiresAt`, and `user`. A
body outside a rule SHALL answer `400 Bad Request` with a message that names the
field. A name that matches a retained user without a case difference SHALL answer
`409 Conflict` with a message that names the name. A body without a JSON content
type SHALL answer `415 Unsupported Media Type`. The response content type SHALL
be `application/json`.

#### Scenario: A new name answers 201

- **GIVEN** a server with no user named `Ada`
- **WHEN** a client sends `POST /v1/auth/register` with `{ "name": "Ada", "password": "correct horse" }`
- **THEN** the response status is `201`
- **AND** the body holds `token`, `expiresAt`, and `user`
- **AND** `user` holds a UUIDv7 `id`, the name `Ada`, and the type `human`

#### Scenario: A duplicate name answers 409

- **GIVEN** a retained user named `Ada`
- **WHEN** a client registers the name `ada`
- **THEN** the response status is `409`
- **AND** the server creates no second user
- **AND** the server issues no token

#### Scenario: A missing password answers 400

- **GIVEN** a body of `{ "name": "Ada" }` and a body of `{ "name": "Ada", "password": "short" }`
- **WHEN** a client sends each body
- **THEN** each response status is `400`
- **AND** the message names the password field

#### Scenario: An unknown body key answers 400

- **GIVEN** a register body that carries an `email` key
- **WHEN** a client sends the body
- **THEN** the response status is `400`
- **AND** the server creates no user

#### Scenario: Register states no existing name

- **GIVEN** a retained user named `Grace`
- **WHEN** a client registers a name that exists with a valid password
- **THEN** the answer states the `409` conflict for a taken name
- **AND** no answer states which credential failed

### Requirement: Login answers one token

`POST /v1/auth/login` SHALL accept a JSON object body with `name` and `password`
and no other key. A matching name and password SHALL answer `200 OK` with
`token`, `expiresAt`, and `user`. A wrong password, an unknown name, and a user
without a credential SHALL each answer `401 Unauthorized` with the message
`Name or password is incorrect.` and the header `WWW-Authenticate: Bearer`.

A body outside a rule SHALL answer `400 Bad Request`. A body without a JSON
content type SHALL answer `415 Unsupported Media Type`. A name inside its failure
window SHALL answer `429 Too Many Requests` with the header `Retry-After`. The
answer SHALL NOT state whether the name exists.

#### Scenario: The right password answers 200

- **GIVEN** a registered user named `Ada`
- **WHEN** a client sends a login for `ada` with the right password
- **THEN** the response status is `200`
- **AND** the body holds `token`, `expiresAt`, and `user`
- **AND** `user` holds the retained id and the name `Ada`

#### Scenario: The wrong password answers 401

- **GIVEN** a registered user
- **WHEN** a client sends a login with another password
- **THEN** the response status is `401`
- **AND** the message is `Name or password is incorrect.`

#### Scenario: An unknown name answers the same 401

- **GIVEN** no retained user named `Nobody`
- **WHEN** a client sends a login for `Nobody` with any password
- **THEN** the response status is `401`
- **AND** the message equals the message of a wrong password

#### Scenario: A user without a credential cannot log in

- **GIVEN** a user created by `POST /v1/users` or an AI user
- **WHEN** a client sends a login for that name with any password
- **THEN** the response status is `401`

#### Scenario: A login body with a wrong type answers 400

- **GIVEN** a body of `{ "name": 7, "password": true }`
- **WHEN** a client sends it to the login operation
- **THEN** the response status is `400`

### Requirement: Logout and session read use the bearer token

`POST /v1/auth/logout` SHALL delete the session of the presented token and answer
`204 No Content` with an empty body. `GET /v1/auth/session` SHALL answer `200 OK`
with `user` and `expiresAt` of the presented token. Both operations SHALL answer
`401 Unauthorized` with the message `Authentication is required.` and the header
`WWW-Authenticate: Bearer` when the header is missing or invalid.

The `session` answer SHALL hold no token value, no `password_hash`, and no
storage field. The two operations SHALL change no user, game, session, or
high-score row. Logout SHALL change only the one `auth_tokens` row.

#### Scenario: A client reads its session

- **GIVEN** a token issued to the user `Ada`
- **WHEN** a client sends `GET /v1/auth/session` with it
- **THEN** the response status is `200`
- **AND** `user` holds the retained id, the name `Ada`, and the type `human`
- **AND** `expiresAt` holds the UTC date form

#### Scenario: A client logs out

- **GIVEN** a valid token
- **WHEN** a client sends `POST /v1/auth/logout` with it
- **THEN** the response status is `204`
- **AND** its body is empty

#### Scenario: A missing token answers 401

- **GIVEN** a running server
- **WHEN** a client sends `GET /v1/auth/session` or `POST /v1/auth/logout`
  without an `Authorization` header
- **THEN** each response status is `401`
- **AND** each response carries `WWW-Authenticate: Bearer`

#### Scenario: A session read changes nothing

- **GIVEN** a server that holds users, games, sessions, and high-score rows
- **WHEN** a client reads `GET /v1/auth/session` ten times
- **THEN** no user, game, session, high-score, or token row changes

