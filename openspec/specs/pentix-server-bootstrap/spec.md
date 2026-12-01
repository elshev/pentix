# pentix-server-bootstrap Specification

## Purpose

Describe the dedicated `PentixServer` application scaffold, the endpoints it exposes, and the deliberate boundaries of the current server increment.
## Requirements
### Requirement: PentixServer depends on shared game primitives instead of duplicating them
The PentixServer application SHALL consume the shared game-primitives package for `Piece` and `Board` concepts instead of defining its own independent piece catalog.

#### Scenario: Shared types are reused by the server

- **GIVEN** the shared game-primitives package exists
- **WHEN** a developer inspects the PentixServer application
- **THEN** the server imports the shared `Piece` and `Board` contracts from the shared package
- **AND** the server does not define a second copy of the piece catalog

### Requirement: The repository contains a dedicated PentixServer application

The repository SHALL include a dedicated `PentixServer` application scaffold that is separate from the browser application and can be started as a Node.js/TypeScript process.

The scaffold SHALL:

- live in its own application directory,
- have a dedicated TypeScript entry point,
- integrate with repository-level scripts or workspace commands,
- expose exactly the endpoints defined by the capabilities that own them, without restating their request and response contracts here. `game-lifecycle` owns `POST /v1/games` and `POST /v1/game-sessions/{id}/next-piece`, and `game-session-start` owns `POST /v1/game-sessions`. `user-management` owns `POST /v1/users`, `GET /v1/users`, and `GET /v1/users/{id}`. `gameplay-mechanics` owns the gameplay endpoints `POST /v1/game-sessions/{id}/move`, `/v1/game-sessions/{id}/rotate`, `/v1/game-sessions/{id}/tick`, and `/v1/game-sessions/{id}/drop`, which map one-to-one to the `GameSessionEngine` operations. `server-demo-run` owns `POST /v1/demo-runs` and `GET /v1/demo-runs/{id}`, and `api-reference` owns `GET /openapi.json` and `GET /docs`. `api-versioning` owns the `/v1` prefix that every API path carries,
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
- **THEN** each endpoint is registered as a declarative `OpenAPIHono` route served through `@hono/node-server`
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

The PentixServer application SHALL provide user management, game creation, session start, next-piece, gameplay, and demo-run endpoints. It SHALL durably persist users, games, and sessions through the engine-agnostic repositories. Its demo runs SHALL keep their games, sessions, and standings in memory only, outside those repositories. It SHALL NOT provide durable history or multiplayer orchestration.

- **GIVEN** the PentixServer application exposes game, session, gameplay, and user endpoints
- **WHEN** a developer reviews its implemented features
- **THEN** it provides user create, list, and get endpoints, requires a `userId` when starting a session, and provides gameplay move, rotate, tick, and drop endpoints
- **AND** it durably persists users, games, and sessions through engine-agnostic repositories
- **AND** it can play demo batches on demand through `POST /v1/demo-runs`, keeping their sessions and standings in memory only and out of those repositories
- **AND** it does not provide durable history or multiplayer orchestration

#### Scenario: Demo runs stay out of the storage layer

- **GIVEN** a server started with any storage implementation
- **WHEN** a demo run completes
- **THEN** no user, game, or session repository was written by that run
- **AND** the server's storage contracts are unchanged by the demo-run capability

### Requirement: Routes validate their declared request contracts

Every route that accepts a request body SHALL validate that body against the schema declared on the route before its handler runs. A body that fails validation SHALL produce `400 Bad Request` with a `{ message }` body, SHALL NOT invoke the handler, and SHALL leave retained state unchanged. The message SHALL name the offending field's rule, including the accepted `1` to `256` range for a demo run's `gameCount`.

A request whose body is present but whose `Content-Type` is not `application/json` or a `+json` type SHALL be rejected with `415 Unsupported Media Type` and a `{ message }` body. A body larger than 1 MiB SHALL be rejected with `400 Bad Request` and a `{ message }` body. A body that is not valid JSON SHALL be rejected with `400 Bad Request` and a `{ message }` body. Transport rejections and domain rejections SHALL use the same `{ message }` envelope, and no rejection SHALL change retained state.

#### Scenario: An invalid body is rejected before the handler runs

- **GIVEN** a running `PentixServer` with retained users
- **WHEN** a client sends `POST /v1/users` with `{ "name": 42 }`
- **THEN** the response status is `400`
- **AND** the body is `{ message }` naming the name rule
- **AND** `GET /v1/users` still lists the same users

#### Scenario: A demo run outside the range is named

- **GIVEN** a running `PentixServer`
- **WHEN** a client sends `POST /v1/demo-runs` with `{ "gameCount": 257 }`
- **THEN** the response status is `400`
- **AND** its message names the accepted `1` to `256` range
- **AND** no demo run is created

#### Scenario: A non-JSON content type is refused

- **GIVEN** a running `PentixServer`
- **WHEN** a client sends `POST /v1/games` with a body and `Content-Type: text/plain`
- **THEN** the response status is `415`
- **AND** its body is `{ message }`
- **AND** no game is created

#### Scenario: Oversized and malformed bodies keep their answers

- **GIVEN** a running `PentixServer`
- **WHEN** a client sends a body larger than 1 MiB, or a body that is not valid JSON, to `POST /v1/games`
- **THEN** each response status is `400`
- **AND** each body is `{ message }`
- **AND** the server keeps answering subsequent requests

### Requirement: Startup reads its storage settings and reports the resolved paths

`apps/pentix-server/src/main.ts` SHALL load its storage settings through `loadPentixServerSettings()` before it builds any store. It SHALL build the SQLite store from the resolved `dataFile`, and it SHALL NOT build a store from a built-in path. It SHALL build the server logger and the client sink from the resolved `logDirectory`.

After the server listens, it SHALL write one `info` record with the listening URL, the API reference path, and the OpenAPI document path. It SHALL write one `info` record with the settings file, the data file, the backup directory, and the log directory. The server logger SHALL write those records to standard output and to `server.log`.

After the records land, the process SHALL write one plain-text banner to standard output. The banner SHALL hold one line of `=` characters above the URLs and one such line below them. It SHALL hold one line with the API reference URL and one line with the OpenAPI document URL. The banner SHALL carry no JSON and SHALL NOT reach `server.log`. `startupBannerLines(options)` in `apps/pentix-server/src/startup-banner.ts` SHALL build the lines from the listening URL and the two paths, and `main.ts` SHALL write them through one `process.stdout.write` call.

A settings failure SHALL print the error message to standard error and SHALL exit with code `1`. The process does not know the log directory before it reads the settings.

`PENTIX_SERVER_HOST` and `PENTIX_SERVER_PORT` SHALL keep their current meaning. The app settings file SHALL NOT hold a host, a port, or any other server setting.

#### Scenario: Startup names the resolved paths

- **GIVEN** the shipped settings file and no environment override
- **WHEN** the server starts
- **THEN** the output names `apps/pentix-server/settings.json`
- **AND** it names `C:\db\pentix\pentix.db` as the data file
- **AND** it names `C:\db\Backups\pentix` as the backup directory
- **AND** it names the repository `logs` folder as the log directory
- **AND** the server answers on its usual host and port

#### Scenario: The startup report also reaches the server log file

- **GIVEN** a server started with a temporary log directory
- **WHEN** the server listens
- **THEN** a stamped `-server.log` file in that directory holds one `info` record per startup fact
- **AND** each record carries the field of its fact
- **AND** no banner line appears in that file

#### Scenario: The banner names the two URLs

- **GIVEN** a server that listens on `http://127.0.0.1:3100`
- **WHEN** a reader reads standard output after the listen
- **THEN** one banner line holds `http://127.0.0.1:3100/docs`
- **AND** one banner line holds `http://127.0.0.1:3100/openapi.json`
- **AND** one line of `=` characters sits above both lines
- **AND** one line of `=` characters sits below both lines

#### Scenario: A broken settings file stops the start

- **GIVEN** a settings file that holds no `dataFile` key
- **WHEN** the server starts
- **THEN** the output names the missing key and the settings file
- **AND** the process exits with code `1`
- **AND** the server opens no store
- **AND** the process opens no log file

#### Scenario: Host and port stay outside the settings file

- **GIVEN** a process that sets `PENTIX_SERVER_PORT` to `3999`
- **WHEN** the server starts from the shipped settings file
- **THEN** the server listens on port `3999`
- **AND** the settings file still holds only `dataFile`, `backupDirectory`, and `logDirectory`

