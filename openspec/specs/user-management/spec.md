# user-management Specification

## Purpose

Define the shared `User` primitive and the `PentixServer` endpoints that create, list, and fetch retained users.
## Requirements
### Requirement: A JSON-serializable User entity exists

The shared `pentix-core` package SHALL define a JSON-serializable `User` with a UUIDv7 string `id`, a non-empty trimmed `name`, a `type` of `human` or `ai`, and a boolean `isAdmin`. The user factory SHALL reject an empty or whitespace-only `id` or `name`. The factory SHALL default `type` to `human` when the caller omits it. The factory SHALL default `isAdmin` to `false` when the caller omits it. An AI user SHALL carry an optional `engineId` naming its demo engine, and the factory SHALL reject an empty or whitespace-only `engineId`.

#### Scenario: A user is created with identity and name

- **GIVEN** a caller creates a `User` with a UUIDv7 `id` and a non-empty `name`
- **WHEN** the returned user is inspected
- **THEN** it exposes the supplied `id` and `name`
- **AND** it reports `type` `human`
- **AND** it reports `isAdmin` `false`

#### Scenario: A user requires a non-empty name

- **GIVEN** a caller attempts to create a `User` with an empty or whitespace-only `name`
- **WHEN** the factory runs
- **THEN** it rejects with an error
- **AND** no user is created

#### Scenario: An AI user keeps its engine binding

- **GIVEN** a caller creates a `User` with `type` `ai` and `engineId` `delphi5`
- **WHEN** the returned user is inspected
- **THEN** it reports `type` `ai` and `engineId` `delphi5`
- **AND** it reports `isAdmin` `false`

#### Scenario: An empty engine id is rejected

- **GIVEN** a caller creates a `User` with an `engineId` of `"   "`
- **WHEN** the factory runs
- **THEN** it rejects with an error
- **AND** no user is created

#### Scenario: A caller sets the admin flag

- **GIVEN** a caller creates a `User` with `isAdmin` `true`
- **WHEN** the returned user is inspected
- **THEN** it reports `isAdmin` `true`

#### Scenario: A non-boolean admin flag is rejected

- **GIVEN** a caller creates a `User` with `isAdmin` `"yes"` or `1`
- **WHEN** the factory runs
- **THEN** it rejects with an error
- **AND** no user is created

### Requirement: PentixServer manages users through REST

`PentixServer` SHALL expose `POST /v1/users` to create and retain a user, `GET /v1/users` to list retained users, and `GET /v1/users/{id}` to fetch a single user.

`POST /v1/users` SHALL require a JSON object body with a non-empty string `name`. It SHALL return `201 Created` with the user JSON on success. The user JSON SHALL carry `id`, `name`, `type`, and `isAdmin`. The created user SHALL always have `isAdmin` `false`, and an `isAdmin` key in the request body SHALL change no stored value. The operation SHALL return `400 Bad Request` for invalid JSON, a non-object body, or a missing, empty, or non-string `name`.

`GET /v1/users` SHALL return `200 OK` with an object whose `users` array contains all retained users, and SHALL return an empty `users` array when none exist. Each entry SHALL carry `isAdmin`.

`GET /v1/users/{id}` SHALL return `200 OK` with the user JSON for a known user, including `isAdmin`. It SHALL return `400 Bad Request` for a malformed id. It SHALL return `404 Not Found` for a well-formed id that does not identify a retained user.

#### Scenario: A client creates a user

- **GIVEN** `PentixServer` is running
- **WHEN** a client sends `POST /v1/users` with `{ "name": "Ada" }`
- **THEN** the server responds with `201 Created`
- **AND** the response has a UUIDv7 `id`, `name` `"Ada"`, and `isAdmin` `false`

#### Scenario: A create body cannot grant the admin flag

- **GIVEN** `PentixServer` is running
- **WHEN** a client sends `POST /v1/users` with `{ "name": "Ada", "isAdmin": true }`
- **THEN** the server responds with `201 Created`
- **AND** the response carries `isAdmin` `false`
- **AND** the stored user carries `isAdmin` `false`

#### Scenario: A client lists users

- **GIVEN** two users have been created
- **WHEN** a client sends `GET /v1/users`
- **THEN** the server responds with `200 OK`
- **AND** the response `users` array contains both retained users
- **AND** each entry carries the boolean `isAdmin`

#### Scenario: A client fetches a known user

- **GIVEN** a user has been created
- **WHEN** a client sends `GET /v1/users/{id}` with that user's id
- **THEN** the server responds with `200 OK` and that user's JSON
- **AND** the JSON carries `isAdmin` `false`

#### Scenario: An unknown user is not found

- **GIVEN** no retained user has the well-formed UUIDv7 supplied by a client
- **WHEN** the client sends `GET /v1/users/{id}` with that id
- **THEN** the server responds with `404 Not Found`

### Requirement: User names are unique

`POST /v1/users` SHALL reject a request whose trimmed `name` matches an existing user's name case-insensitively, returning `409 Conflict` and creating no new user.

#### Scenario: A duplicate name is rejected

- **GIVEN** a user named `"Ada"` already exists
- **WHEN** a client sends `POST /v1/users` with `{ "name": "ada" }`
- **THEN** the server responds with `409 Conflict`
- **AND** no new user is created

