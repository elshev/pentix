## ADDED Requirements

### Requirement: Registration stores one credential on the user

`POST /v1/auth/register` SHALL create the user through the same name rule as
`POST /v1/users`. It SHALL write one `users` row with the UUIDv7 id, the trimmed
name, the type `human`, and the salted password hash. The in-memory user map and
the store SHALL hold that user after the answer, so `GET /v1/users` lists the new
name.

A user name SHALL stay unique across every user type, compared case-insensitively.
A register request and a `POST /v1/users` request SHALL refuse a name that another
user holds, with `409 Conflict`.

#### Scenario: A registered user appears in the user list

- **GIVEN** an empty server
- **WHEN** a client registers the name `Ada`
- **AND** a client reads `GET /v1/users`
- **THEN** the list holds one user named `Ada`
- **AND** that user reports the type `human`

#### Scenario: A name is unique across the creation paths

- **GIVEN** a user named `Ada` created by `POST /v1/users`
- **WHEN** a client registers the name `ADA`
- **THEN** the response status is `409`
- **AND** the server holds one user named `Ada`

#### Scenario: A restart keeps the credential

- **GIVEN** a registered user on a durable store
- **WHEN** the server restarts on that data file
- **THEN** a login for that user answers `200`
- **AND** the wrong password still answers `401`

### Requirement: A user without a credential cannot log in

A retained user whose `password_hash` is absent SHALL NOT authenticate. That
covers an AI user and a human user created by `POST /v1/users`. A login for such a
name SHALL answer `401 Unauthorized` with the message
`Name or password is incorrect.`, for every password.

The user JSON SHALL stay the same on every read, so no operation adds a
credential field to `GET /v1/users` or `GET /v1/users/{id}`.

#### Scenario: A created user cannot sign in

- **GIVEN** a user named `Ada` created by `POST /v1/users`
- **WHEN** a client sends a login for `Ada` with any password
- **THEN** the response status is `401`

#### Scenario: An AI user cannot sign in

- **GIVEN** an AI user of the demo engine `delphi5`
- **WHEN** a client sends a login for that user name with any password
- **THEN** the response status is `401`
- **AND** the server issues no token

#### Scenario: The listed user carries no credential

- **GIVEN** a registered user
- **WHEN** a client sends `GET /v1/users`
- **THEN** each entry holds `id`, `name`, and `type`
- **AND** no entry holds a password field or a hash field
