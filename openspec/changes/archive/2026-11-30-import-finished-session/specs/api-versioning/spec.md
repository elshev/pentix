## MODIFIED Requirements

### Requirement: Every API endpoint lives under the `/v1` prefix

`PentixServer` SHALL expose each REST endpoint under the `/v1` path prefix. The endpoints are:

- `POST /v1/games`
- `GET /v1/games/{gameId}/replays`
- `POST /v1/game-sessions`
- `POST /v1/game-sessions/{id}/next-piece`
- `POST /v1/game-sessions/{id}/move`
- `POST /v1/game-sessions/{id}/rotate`
- `POST /v1/game-sessions/{id}/tick`
- `POST /v1/game-sessions/{id}/drop`
- `POST /v1/session-imports`
- `POST /v1/users`
- `GET /v1/users`
- `GET /v1/users/{id}`
- `POST /v1/demo-runs`
- `GET /v1/demo-runs/{id}`
- `GET /v1/high-scores`
- `GET /v1/high-scores/{sessionId}`
- `POST /v1/client-logs`

One exported constant SHALL hold the prefix. Every route config SHALL build its path from that constant, and no route config SHALL repeat the prefix as a literal. The version SHALL appear only in the path. The server SHALL NOT read a version from a request header or a query parameter. It SHALL NOT add a version field to a response body or to a response `Content-Type`.

The two documentation endpoints `GET /docs` and `GET /openapi.json` SHALL stay outside the prefix, because they describe the server rather than one API version.

#### Scenario: A versioned endpoint answers

- **GIVEN** a running `PentixServer`
- **WHEN** a client sends `POST /v1/users` with `{ "name": "Ada" }`
- **THEN** the response status is `201`
- **AND** the response body is the created user

#### Scenario: Every route carries the prefix

- **GIVEN** the server's route table
- **WHEN** a developer inspects the registered method-and-path pairs
- **THEN** every API path starts with `/v1`
- **AND** no API path repeats the prefix
- **AND** no documentation path starts with the prefix

#### Scenario: The version lives only in the path

- **GIVEN** a valid request to a versioned endpoint
- **WHEN** a reviewer inspects the request and the response
- **THEN** no request header selects the version
- **AND** no query parameter selects the version
- **AND** the response body and `Content-Type` carry no version marker
