## MODIFIED Requirements

### Requirement: The repository contains a dedicated PentixServer application

The repository SHALL include a dedicated `PentixServer` application scaffold that is separate from the browser application and can be started as a Node.js/TypeScript process.

The scaffold SHALL:

- live in its own application directory,
- have a dedicated TypeScript entry point,
- integrate with repository-level scripts or workspace commands,
- expose exactly the endpoints defined by the capabilities that own them, without restating their request and response contracts here. `game-lifecycle` owns `POST /v1/games` and `POST /v1/game-sessions/{id}/next-piece`, and `game-session-start` owns `POST /v1/game-sessions`. `user-management` owns `POST /v1/users`, `GET /v1/users`, and `GET /v1/users/{id}`. `high-scores` owns `GET /v1/high-scores`, `GET /v1/high-scores/{sessionId}`, and `GET /v1/high-scores/{sessionId}/game`. `server-demo-run` owns `POST /v1/demo-runs` and `GET /v1/demo-runs/{id}`, and `api-reference` owns `GET /openapi.json` and `GET /docs`. `api-versioning` owns the `/v1` prefix that every API path carries,
- serve its HTTP endpoints through an OpenAPI-aware Hono application (`OpenAPIHono`) mounted on a Node.js HTTP server via `@hono/node-server`. The application delegates routing, JSON serialization, and error handling to Hono. It declares every route's path parameters, request bodies, and responses with the zod schemas that validate the request and generate the OpenAPI document,
- persist users, games, and sessions through the repositories defined by `storage-repositories`,
- and remain intentionally limited with respect to multiplayer orchestration and durable history APIs.

#### Scenario: A dedicated server application exists

- **GIVEN** the repository
- **WHEN** a developer inspects the repository structure and server entry points
- **THEN** they find a dedicated PentixServer application directory and startup entry point
- **AND** the repository provides a documented command to run it
- **AND** they can reach every endpoint's contract from the capability that owns it

#### Scenario: The server serves HTTP through an OpenAPI-aware Hono application

- **GIVEN** the PentixServer application is running
- **WHEN** a developer inspects its HTTP transport
- **THEN** the application registers each endpoint as a declarative `OpenAPIHono` route on `@hono/node-server`
- **AND** each route declares its parameters, request body, and responses with zod schemas
- **AND** every registered route appears in the document served by `GET /openapi.json`
- **AND** the server retains host and port as configurable server settings
- **AND** requests and responses keep the JSON shapes and status codes defined by the owning capabilities

#### Scenario: The demo-run endpoints belong to the demo capability

- **GIVEN** the PentixServer application is running
- **WHEN** a developer looks for the contract of `POST /v1/demo-runs` or `GET /v1/demo-runs/{id}`
- **THEN** that contract lives in `server-demo-run`
- **AND** the bootstrap spec does not restate its request body, statuses, or result shape

#### Scenario: The documentation endpoints belong to the API reference capability

- **GIVEN** the PentixServer application is running
- **WHEN** a developer looks for the contract of `GET /openapi.json` or `GET /docs`
- **THEN** that contract lives in `api-reference`
- **AND** the bootstrap spec only lists the two endpoints without restating their documents or UI behavior

### Requirement: The functional server increment stays narrow

The PentixServer application SHALL provide user management, game creation, session start, next-piece, and demo-run endpoints. It SHALL durably persist users, games, and sessions through the engine-agnostic repositories. Its demo runs SHALL keep their games, sessions, and standings in memory only, outside those repositories. It SHALL NOT provide a request-driven gameplay action endpoint, durable history, or multiplayer orchestration.

#### Scenario: The implemented features stay narrow

- **GIVEN** the PentixServer application exposes game, session, and user endpoints
- **WHEN** a developer reviews its implemented features
- **THEN** it provides user create, list, and get endpoints, requires a `userId` when starting a session, and provides `next-piece`
- **AND** it provides no `move`, `rotate`, `tick`, or `drop` endpoint
- **AND** it durably persists users, games, and sessions through engine-agnostic repositories
- **AND** it can play demo batches on demand through `POST /v1/demo-runs`, keeping their sessions and standings in memory only and out of those repositories
- **AND** it does not provide durable history or multiplayer orchestration

#### Scenario: Demo runs stay out of the storage layer

- **GIVEN** a server started with any storage implementation
- **WHEN** a demo run completes
- **THEN** that run writes no user, game, or session repository
- **AND** the demo-run capability changes no storage contract
