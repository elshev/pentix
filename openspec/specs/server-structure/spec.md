# server-structure Specification

## Purpose
TBD - created by archiving change refactor-pentix-server. Update Purpose after archive.
## Requirements
### Requirement: The server holds each shared rule in one module

`apps/pentix-server` SHALL hold each rule that more than one module needs in exactly one module. One owner SHALL serve the UUIDv7 form, the user-type list, the score order, the missing-entity rejection, the route error response, and the stored-session guard. A module that needs one of those rules SHALL import the owner. It SHALL NOT restate the rule. A new rule SHALL need one edit, in the owner.

#### Scenario: One module defines the UUIDv7 form

- **GIVEN** the `apps/pentix-server` sources
- **WHEN** a reader searches for the UUIDv7 pattern
- **THEN** one module defines it
- **AND** the route schemas and the score module import that module
- **AND** no other module holds a copy of the pattern

#### Scenario: One module defines the user-type list

- **GIVEN** the `pentix-core` sources
- **WHEN** a reader searches for the list of user types
- **THEN** one module holds that list beside the `UserType` union
- **AND** the route schemas and both storage implementations read that list

#### Scenario: One module defines the score order

- **GIVEN** a stored score row and a ranked game session
- **WHEN** the server orders either one
- **THEN** both calls reach one comparator
- **AND** the comparator orders by score, then by achievement date, then by session id

#### Scenario: One helper builds a route error response

- **GIVEN** the route configs in `api/routes.ts`
- **WHEN** a reader searches for an `application/json` content block that carries `ErrorResponseSchema`
- **THEN** one helper builds that block
- **AND** each route states only the description of its status code

#### Scenario: One guard reads a stored session

- **GIVEN** a session id
- **WHEN** the high-score detail builder or the game high-score builder reads that session
- **THEN** both call one helper
- **AND** the helper answers the session, its log, and its game, or `undefined`

### Requirement: Each API operation declares one route config and one handler entry

Each API operation SHALL have one route config and one handler entry. The handler table SHALL key on the route config itself, so each path has one statement. The table SHALL sit in one module-level map. Building the routes SHALL fail with a clear error when a config holds no handler entry, and the suite SHALL assert the same pairing. The change SHALL NOT add a field to the OpenAPI document.

#### Scenario: A route is one config and one handler entry

- **GIVEN** the route map in `api/routes.ts`
- **WHEN** a developer adds one API operation
- **THEN** the operation needs one route config and one handler entry
- **AND** the registered pairs and the not-found message gain the operation with no further edit

#### Scenario: A config without a handler entry fails

- **GIVEN** a route config whose handler entry is missing
- **WHEN** the server builds its routes
- **THEN** the build throws an error that names the route key
- **AND** the suite fails on the same pairing

### Requirement: The API version has one owner for every application

`pentix-core` SHALL hold `API_VERSION`, `API_BASE_PATH`, `API_DOCUMENT_VERSION`, and `versionedPath`. `apps/pentix-server` and `apps/pentix-web` SHALL build every API path and every route key through that owner. A route key SHALL derive from its config path, and no module SHALL state the version segment as a path of its own.

#### Scenario: The web client builds a path through the shared owner

- **GIVEN** the browser endpoint constants
- **WHEN** a reader searches the `apps/pentix-web` sources for a version segment
- **THEN** no constant holds one
- **AND** every constant calls `versionedPath`

#### Scenario: One major-version bump changes one value

- **GIVEN** a planned bump from major version `1` to `2`
- **WHEN** the change edits `API_VERSION`
- **THEN** every server route path, every route key, every web endpoint path, and the document `info.version` follow
- **AND** no other file states the segment

### Requirement: The server test suite builds its cases from shared fixtures

`tests/pentix-server.test.mjs` SHALL hold one fixture per repeated test setup. The suite SHALL hold one server opener, one temporary-data-file fixture, one fake lifecycle, and one rejection assert. A test SHALL state only the behavior it checks. A test that also releases a storage handle, or that skips when IPv6 loopback is absent, MAY keep its own `finally` block. The test count and the test names SHALL NOT change in a refactor of the suite.

#### Scenario: A test opens and closes a server through one fixture

- **GIVEN** a test that needs a running server
- **WHEN** the test runs
- **THEN** one fixture opens the server, runs the test body, and closes the server
- **AND** the test holds no `try` and `finally` block of its own

#### Scenario: A test needs a temporary data file

- **GIVEN** a test that needs a SQLite file
- **WHEN** the test runs
- **THEN** one fixture creates the directory and hands over the data file path
- **AND** the fixture removes the directory when the test ends

#### Scenario: One helper asserts a rejection

- **GIVEN** a response that must carry a `{ message }` body
- **WHEN** a test asserts the status and the message
- **THEN** one helper states the status check and the message check
- **AND** each test passes only the expected status code

### Requirement: The refactor changes no observable behavior

The change SHALL keep every route path, request schema, response schema, status code, response header, error message, order rule, and stored row. The OpenAPI document SHALL list the same operations, schemas, and descriptions. The storage schema version SHALL stay at `3`.

#### Scenario: Every error message keeps its text

- **GIVEN** a request that the server rejects
- **WHEN** the refactor is complete
- **THEN** the response status and the `message` text are the same as before the refactor
- **AND** the suite passes with no changed text assertion

#### Scenario: The document keeps its operations

- **GIVEN** the OpenAPI document that the server serves
- **WHEN** a reader compares it with the document before the refactor
- **THEN** every operation path, summary, tag, schema, and description is the same

