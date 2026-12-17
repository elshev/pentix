# api-reference Specification

## Purpose

Define the OpenAPI 3.1 document and the browser Swagger UI that expose and exercise every `PentixServer` endpoint. Define how that document stays consistent with the route handlers.
## Requirements
### Requirement: PentixServer publishes a machine-readable OpenAPI document

`PentixServer` SHALL serve `GET /openapi.json` with `200 OK` and an OpenAPI `3.1.0` JSON document. The document SHALL describe every API endpoint the server exposes - `POST /v1/games`, `GET /v1/games/{gameId}/replays`, `POST /v1/game-sessions`, `POST /v1/game-sessions/{id}/next-piece`, `POST /v1/session-imports`, `POST /v1/users`, `GET /v1/users`, `GET /v1/users/{id}`, `GET /v1/users/{id}/settings`, `PUT /v1/users/{id}/settings`, `POST /v1/demo-runs`, `GET /v1/demo-runs/{id}`, `GET /v1/high-scores`, `GET /v1/high-scores/{sessionId}`, `GET /v1/high-scores/{sessionId}/game`, and `POST /v1/client-logs` - without restating their business rules. The two documentation endpoints SHALL be excluded from the document, so the console lists API operations only.

Each operation in the document SHALL carry its HTTP method, path, and a summary. It SHALL carry a tag that groups the operation with the capability that owns it. It SHALL carry its path parameters and its request body schema when it accepts one. It SHALL carry the response schemas for the status codes it returns. The document SHALL be generated from the same zod schemas that the routes use to validate requests. It SHALL NOT be a separately maintained file. The document's `servers` entry SHALL be the origin of the request that fetched it. A client that executes operations from the document then targets the running host and port.

Every operation path in the document SHALL carry the `/v1` prefix. The document SHALL NOT describe an unprefixed form of an operation. Its `info.version` field SHALL report `1.0.0`.

The two settings operations SHALL carry the `Settings` tag. They SHALL document the `id` path parameter, the required `authorization` header, and the `200`, `400`, `401`, and `403` response schemas. The replace operation SHALL document a request body with one `settings` object, and it SHALL document its `415` response for a body without a JSON content type.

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

#### Scenario: The document documents the four score reads

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the document
- **THEN** it lists `GET /v1/high-scores`, `GET /v1/high-scores/{sessionId}`, `GET /v1/high-scores/{sessionId}/game`, and `GET /v1/games/{gameId}/replays`
- **AND** the three high-score operations carry the `High scores` tag
- **AND** the replay operation carries the `Games` tag
- **AND** the list operation documents the required `type` query parameter with its `ai`, `human`, and `both` values
- **AND** the list entry schema documents the five positions in order, with the user type last
- **AND** the detail operation documents the optional `bestSessionCount` query parameter and the `200`, `400`, and `404` response schemas
- **AND** the detail schema carries no `game` field and no `actions` field
- **AND** the game operation documents its `sessionId` path parameter, the required `type` query parameter, and its `200`, `400`, and `404` response schemas
- **AND** the game schema carries `gameId`, `type`, and `scores`, and it reuses the list entry schema
- **AND** the replay operation documents its path parameter, the `bestSessionCount` parameter, and the `200`, `400`, and `404` schemas
- **AND** the replay `game` schema documents `board` as a `0`/`1` line and `pieceIds` as a base64 string
- **AND** each replay session schema documents an `actions` array of per-piece action strings

#### Scenario: The document documents the import operation

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the document
- **THEN** it lists `POST /v1/session-imports`
- **AND** the operation carries the `Sessions` tag and a request body schema with `name`, `openingLevel`, `pieceIds`, and `pieces`
- **AND** it documents the `201`, `400`, and `409` response schemas
- **AND** the `201` schema documents `sessionId`, `score`, `clearedLines`, and `blocks`

#### Scenario: The document documents the client log operation

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the document
- **THEN** it lists `POST /v1/client-logs`
- **AND** that operation carries the `Logs` tag and a request body schema with `records`
- **AND** it documents the `202` and `400` response schemas
- **AND** the record schema documents `time`, `level`, and `message` as required fields

#### Scenario: The document documents the settings operations

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the document
- **THEN** it lists `GET /v1/users/{id}/settings` and
  `PUT /v1/users/{id}/settings`
- **AND** both operations carry the `Settings` tag
- **AND** both document the `id` path parameter and the required
  `authorization` header
- **AND** both document the `200`, `400`, `401`, and `403` responses
- **AND** the replace operation documents its `415` response
- **AND** the replace operation documents a request body whose `settings` value
  is the `UserSettings` schema
- **AND** the `UserSettings` schema documents `highScores.showAi`,
  `game.rotateDirection`, `game.startingLevel`, and `game.showNextPiece`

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

### Requirement: PentixServer serves a Swagger UI to exercise the API

`PentixServer` SHALL serve `GET /docs` with `200 OK` and an HTML page that renders the document from `GET /openapi.json` through Swagger UI, titled `PentixServer API`, with **Try it out** available on every operation. The page SHALL load the Swagger UI stylesheet and script from this server under `/docs/swagger-ui-dist/*`. The server SHALL serve those files from the installed `swagger-ui-dist` package, so the page needs no CDN, internet access, or build-time asset copy. Both the page and its assets SHALL be read-only and available whenever the server runs, without an extra command-line flag or environment variable.

The page SHALL describe the current `/v1` API version, because the document it renders lists only `/v1` operations.

#### Scenario: The browser console is served

- **GIVEN** a running `PentixServer`
- **WHEN** a browser requests `GET /docs`
- **THEN** the response status is `200` with an HTML content type
- **AND** the page title is `PentixServer API`
- **AND** the page loads its specification from `/openapi.json`

#### Scenario: The UI assets are served by the server

- **GIVEN** the page returned by `GET /docs`
- **WHEN** its stylesheet and script URLs are inspected
- **THEN** they point at `/docs/swagger-ui-dist/` on the same origin
- **AND** requesting those URLs returns `200` with a CSS and a JavaScript content type
- **AND** the page references no external host

#### Scenario: A browser executes a real request

- **GIVEN** the page is open in a browser and the operator expands `POST /v1/users`
- **WHEN** the operator executes it with `{ "name": "Ada" }` through **Try it out**
- **THEN** the page reports `201 Created` with the new user
- **AND** `GET /v1/users` lists that user

#### Scenario: Documentation requests change nothing

- **GIVEN** a `PentixServer` retaining users, games, and sessions
- **WHEN** a client fetches `GET /docs`, `GET /openapi.json`, and the UI assets
- **THEN** no user, game, session, or demo run is created, updated, or deleted
- **AND** subsequent API responses are identical to those before the documentation requests

### Requirement: The document cannot drift from the handlers

The server's test suite SHALL validate the responses of every endpoint against the same zod schemas the document publishes. It SHALL assert that the set of documented operations equals the set of API routes the server registers. The two documentation endpoints are excluded from that comparison. A handler payload that stops matching its documented schema SHALL fail the test suite. An API route that is added or deleted without its declaration SHALL also fail the test suite.

#### Scenario: A response that outgrows its schema fails

- **GIVEN** a handler that renames or drops a documented response field
- **WHEN** the server test suite runs
- **THEN** the contract test fails and names the offending field
- **AND** the failure is reported without contacting an external service

#### Scenario: Every API route is documented

- **GIVEN** the running server and its `GET /openapi.json` document
- **WHEN** the test suite compares the documented method-and-path pairs with the server's registered API routes
- **THEN** the two sets are equal once the two documentation endpoints are excluded
- **AND** adding an API route without a declaration fails the comparison in either direction

### Requirement: The API reference stays additive

The documentation endpoints SHALL be read-only `GET` operations that add no state, no authentication requirement, and no behavior change to the existing API. `GET /` SHALL keep answering the `404 Not Found` fallback, and that fallback's message SHALL name `GET /docs` and `GET /openapi.json` alongside the supported versioned API endpoints.

#### Scenario: The root path is still not found

- **GIVEN** a running `PentixServer`
- **WHEN** a client requests `GET /`
- **THEN** the response status is `404`
- **AND** the fallback message names `/docs` and `/openapi.json`

#### Scenario: Existing endpoints are unchanged

- **GIVEN** the server with the API reference in place
- **WHEN** a client calls an existing endpoint such as `POST /v1/games`
- **THEN** its status code, response body, and content type match the behavior defined by its owning capability
- **AND** the response carries no documentation-specific fields

### Requirement: The document states the UTC date form

Every `achievedAt` field in the OpenAPI document SHALL hold the
`UTC_DATE_PATTERN` pattern and a description that states the UTC date string
form. `UtcDateSchema` SHALL define that field once, and the list entry, the
high-score detail, and the replay schemas SHALL reuse it. The document SHALL NOT
state a date form that the server accepts and the high-score reader rejects.

#### Scenario: The three date fields carry the pattern

- **GIVEN** a running server
- **WHEN** a client reads `/openapi.json`
- **THEN** each `achievedAt` field holds the UTC date pattern
- **AND** each description names the form `YYYY-MM-DDTHH:mm:ss.sssZ`

#### Scenario: A local date fails the schema

- **GIVEN** a response body whose `achievedAt` is `2026-11-29T10:00:00`
- **WHEN** the test suite validates the body against the published schema
- **THEN** the validation fails
- **AND** the failure names the `achievedAt` field

### Requirement: The document names the client log correlation header

The OpenAPI document SHALL document the optional `x-correlation-id` request header on `POST /v1/client-logs`. The header schema SHALL be a string. Its description SHALL state the accepted length and characters.

The `info.description` of the document SHALL name the correlation id and the `X-Correlation-ID` response header, so a reader knows that every response carries one value.

#### Scenario: The client log operation documents the header

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads `GET /openapi.json`
- **THEN** the `POST /v1/client-logs` operation documents one optional `x-correlation-id` header parameter
- **AND** the document description names the correlation id

### Requirement: The document documents the replay operations

The OpenAPI document SHALL list `GET /v1/high-scores/{sessionId}/replay` with the
`High scores` tag, its `sessionId` path parameter, and its `200`, `400`, and `404`
response schemas. The `200` schema SHALL carry `sessionId`, `game`, and the optional
`level` from `0` to `9`. The `game` field SHALL reuse the compact game schema that
`POST /v1/games` publishes, so the document states one game form.

The `POST /v1/session-imports` body schema SHALL document the optional `gameId`,
`engineId`, and `seedColumn` fields beside `openingLevel`, `pieceIds`, and `pieces`.
Its `201` schema SHALL document `sessionId`, `score`, `clearedLines`, and `blocks`.
It SHALL also document `stored` and the optional `replacedSessionId`. The operation
SHALL document the `200` response of a replay that stores nothing. It SHALL also
document the `404` response of an unknown game or engine and the `409` response of
an unfinished log.

#### Scenario: The document lists the replay read

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads `GET /openapi.json`
- **THEN** it lists `GET /v1/high-scores/{sessionId}/replay`
- **AND** the operation carries the `High scores` tag and the `sessionId` path parameter
- **AND** its `200` schema carries `game` and `level`
- **AND** the `game` schema equals the compact game schema of `POST /v1/games`

#### Scenario: The document lists the replay body fields

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the `POST /v1/session-imports` operation
- **THEN** its body schema documents `gameId`, `engineId`, and `seedColumn` as optional fields
- **AND** its `201` schema documents `stored` and `replacedSessionId`
- **AND** it documents a `200` response

#### Scenario: The route set stays complete

- **GIVEN** the running server and its document
- **WHEN** the contract test compares the documented method-and-path pairs with the registered routes
- **THEN** the two sets are equal once the server excludes the two documentation endpoints

### Requirement: The document documents the settings update time
The `UserSettingsResponse` schema of both settings operations SHALL document a required `updated` field beside `settings`. The field SHALL be a string in the UTC date form for a stored document with an update time. It SHALL accept `null` for a user with no stored row or a row written before the column. The replace request body SHALL NOT carry an `updated` field, because the server clock owns the value.

#### Scenario: The documented settings answer carries the update time

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the document
- **THEN** the `UserSettingsResponse` schema lists `settings` and `updated`
- **AND** the `updated` field is required
- **AND** its type accepts a UTC date string and `null`
- **AND** both settings operations use that schema for their `200` answer

#### Scenario: The replace body carries no update time

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the replace operation of the document
- **THEN** its request body lists `settings` only
- **AND** it lists no `updated` field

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

