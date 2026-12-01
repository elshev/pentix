## MODIFIED Requirements

### Requirement: PentixServer publishes a machine-readable OpenAPI document

`PentixServer` SHALL serve `GET /openapi.json` with `200 OK` and an OpenAPI
`3.1.0` JSON document. The document SHALL describe every API endpoint the server
exposes — `POST /v1/games`, `GET /v1/games/{gameId}/replays`,
`POST /v1/game-sessions`, `POST /v1/game-sessions/{id}/next-piece`,
`POST /v1/game-sessions/{id}/move`, `POST /v1/game-sessions/{id}/rotate`,
`POST /v1/game-sessions/{id}/tick`, `POST /v1/game-sessions/{id}/drop`,
`POST /v1/session-imports`, `POST /v1/auth/register`, `POST /v1/auth/login`,
`POST /v1/auth/logout`, `GET /v1/auth/session`, `POST /v1/users`,
`GET /v1/users`, `GET /v1/users/{id}`, `POST /v1/demo-runs`,
`GET /v1/demo-runs/{id}`, `GET /v1/high-scores`,
`GET /v1/high-scores/{sessionId}`, and `POST /v1/client-logs` — without restating
their business rules. The two documentation endpoints SHALL be excluded from the
document, so the console lists API operations only.

Each operation in the document SHALL carry its HTTP method, path, and a summary.
It SHALL carry a tag that groups the operation with the capability that owns it.
It SHALL carry its path parameters and its request body schema when it accepts
one. It SHALL carry the response schemas for the status codes it returns. The
document SHALL be generated from the same zod schemas that the routes use to
validate requests. It SHALL NOT be a separately maintained file. The document's
`servers` entry SHALL be the origin of the request that fetched it. A client that
executes operations from the document then targets the running host and port.

Every operation path in the document SHALL carry the `/v1` prefix. The document
SHALL NOT describe an unprefixed form of an operation. Its `info.version` field
SHALL report `1.0.0`.

The `POST /v1/session-imports` operation SHALL document the required
`Authorization` header and a body without `name`. The four authentication
operations SHALL document their own bodies and the `Authorization` header where
they require it.

#### Scenario: The document lists every endpoint

- **GIVEN** a running `PentixServer`
- **WHEN** a client fetches `GET /openapi.json`
- **THEN** the response status is `200`
- **AND** its `paths` contain every endpoint listed in this requirement with the correct HTTP methods
- **AND** every operation path starts with `/v1`
- **AND** every operation carries a summary and a tag

#### Scenario: The document reports version 1.0.0

- **GIVEN** a running `PentixServer`
- **WHEN** a client fetches the document
- **THEN** its `info.version` field is `1.0.0`

#### Scenario: The document documents the three score reads

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the document
- **THEN** it lists `GET /v1/high-scores`, `GET /v1/high-scores/{sessionId}`, and `GET /v1/games/{gameId}/replays`
- **AND** the two high-score operations carry the `High scores` tag
- **AND** the replay operation carries the `Games` tag
- **AND** the list operation documents the required `type` query parameter with its `ai`, `human`, and `both` values
- **AND** the list entry schema documents the five positions in order, with the user type last
- **AND** the detail operation documents the optional `bestSessionCount` query parameter and the `200`, `400`, and `404` response schemas
- **AND** the detail schema carries no `game` field and no `actions` field
- **AND** the replay operation documents its path parameter, the `bestSessionCount` parameter, and the `200`, `400`, and `404` schemas
- **AND** the replay `game` schema documents `board` as a `0`/`1` line and `pieceIds` as a base64 string
- **AND** each replay session schema documents an `actions` array of per-piece action strings

#### Scenario: The document documents the import operation

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the document
- **THEN** it lists `POST /v1/session-imports`
- **AND** the operation carries the `Sessions` tag and a request body schema with `openingLevel`, `pieceIds`, and `pieces`
- **AND** the body schema carries no `name` property
- **AND** the operation documents the required `authorization` header
- **AND** it documents the `201`, `400`, `401`, `403`, and `409` response schemas
- **AND** the `201` schema documents `sessionId`, `score`, `clearedLines`, and `blocks`

#### Scenario: The document documents the client log operation

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the document
- **THEN** it lists `POST /v1/client-logs`
- **AND** that operation carries the `Logs` tag and a request body schema with `records`
- **AND** it documents the `202` and `400` response schemas
- **AND** the record schema documents `time`, `level`, and `message` as required fields

#### Scenario: The document declares OpenAPI 3.1

- **GIVEN** a running `PentixServer`
- **WHEN** a client fetches the document
- **THEN** its `openapi` field is `3.1.0`
- **AND** its `info.title` names the Pentix server API

#### Scenario: The document targets the running origin

- **GIVEN** a `PentixServer` listening on an ephemeral test port
- **WHEN** a client fetches the document from that origin
- **THEN** the document's `servers` entry reports that exact origin
- **AND** operations executed from the document resolve against that origin

#### Scenario: The document comes from the route schemas

- **GIVEN** the demo-run request body refuses a `gameCount` outside `1` to `256`
- **WHEN** a client reads the document
- **THEN** the documented body schema states those integer bounds
- **AND** no repository file other than the route schema definitions repeats those bounds for documentation purposes

## ADDED Requirements

### Requirement: The document documents the authentication operations

The document SHALL list `POST /v1/auth/register`, `POST /v1/auth/login`,
`POST /v1/auth/logout`, and `GET /v1/auth/session` under the tag
`Authentication`. The register and login operations SHALL document a request body
with `name` and `password`. The register operation SHALL document its `201`
success schema with `token`, `expiresAt`, and `user`, and its `400`, `409`, and
`415` failure schemas. The login operation SHALL document its `200` success
schema with the same three fields, and its `400`, `401`, `415`, and `429`
failure schemas.

The logout and session operations SHALL document the required `authorization`
header and the `401` response schema. The `user` schema of the four operations
SHALL hold `id`, `name`, `type`, and the optional `engineId`, and it SHALL hold no
credential field.

#### Scenario: The document lists the four operations

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads `GET /openapi.json`
- **THEN** it lists the four `/v1/auth` operations
- **AND** each operation carries the `Authentication` tag and a summary

#### Scenario: The document carries the register body

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the `POST /v1/auth/register` operation
- **THEN** its body schema requires `name` and `password`
- **AND** it documents the `201`, `400`, `409`, and `415` response schemas

#### Scenario: The document carries the login body

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the `POST /v1/auth/login` operation
- **THEN** its body schema requires `name` and `password`
- **AND** it documents the `200`, `400`, `401`, `415`, and `429` response schemas

#### Scenario: The document carries the bearer header

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the logout, session, and import operations
- **THEN** each operation documents one required `authorization` header
- **AND** each documents the `401` response schema

#### Scenario: The user schema carries no credential

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the `user` schema of the authentication operations
- **THEN** the schema holds `id`, `name`, and `type`
- **AND** it holds no password field and no hash field

#### Scenario: The contract test covers the new operations

- **GIVEN** the server test suite
- **WHEN** it compares the documented operations with the registered routes
- **THEN** the four `/v1/auth` operations appear in both sets
- **AND** a register answer that drops `expiresAt` fails the schema validation

