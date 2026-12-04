## ADDED Requirements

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
