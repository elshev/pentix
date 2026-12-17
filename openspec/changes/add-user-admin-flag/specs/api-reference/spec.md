## ADDED Requirements

### Requirement: The document describes the admin flag of a user

The OpenAPI document SHALL describe `isAdmin` as a required boolean property of
the `User` schema. Every operation that answers a user JSON SHALL reference that
schema. `CreateUserRequestSchema` SHALL NOT carry an `isAdmin` property, so a
client cannot send the flag on create.

#### Scenario: The User schema carries the admin flag

- **GIVEN** a running `PentixServer`
- **WHEN** a client fetches `GET /openapi.json`
- **THEN** the `User` schema lists `isAdmin` with the type `boolean`
- **AND** the schema requires `isAdmin`

#### Scenario: The create body carries no admin flag

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the `CreateUserRequest` schema of the document
- **THEN** the schema carries `name` only
- **AND** it carries no `isAdmin` property

#### Scenario: Every user answer uses the User schema

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the response schema of `POST /v1/users`,
  `GET /v1/users`, `GET /v1/users/{id}`, `POST /v1/auth/register`,
  `POST /v1/auth/login`, and `GET /v1/auth/session`
- **THEN** each user value references the `User` schema
