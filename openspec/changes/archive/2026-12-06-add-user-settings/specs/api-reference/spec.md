## MODIFIED Requirements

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
