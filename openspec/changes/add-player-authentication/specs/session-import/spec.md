## MODIFIED Requirements

### Requirement: The import body names one finished game

`POST /v1/session-imports` SHALL require `Authorization: Bearer <token>`. The
token SHALL name a retained human user. The operation SHALL accept a JSON body
with `openingLevel`, `pieceIds`, and `pieces`. `openingLevel` SHALL hold an
integer from `1` to `10`. `pieceIds` SHALL hold `2` to `400` integers, each a
piece id of the shared catalog. `pieces` SHALL hold `1` to `399` entries, and
entry `n` SHALL belong to `pieceIds[n]`. `pieces` SHALL hold fewer entries than
`pieceIds`, so the replay needs no random piece for the spawn after the last
played piece.

Each entry SHALL carry `actions`, a string of `1` to `200` characters. Each
character SHALL be one of `T`, `L`, `R`, `C`, `A`, or `H`. A soft-drop code SHALL
not appear. The body SHALL carry no board, score, level statistic, line count, or
`name`, and an unknown key SHALL fail the body.

A valid body SHALL answer `201 Created` with `sessionId`, `score`, `clearedLines`,
and `blocks`. `sessionId` SHALL be a UUIDv7 string. A missing or invalid token
SHALL answer `401 Unauthorized` with the message `Authentication is required.`. A
body outside this rule SHALL answer `400 Bad Request` with a message that names
the field, and the response content type SHALL be `application/json`.

#### Scenario: A valid body answers 201

- **GIVEN** a running server and a finished game of three pieces
- **WHEN** a client posts the body of that game with a valid token
- **THEN** the response status is `201`
- **AND** its `sessionId` matches the UUIDv7 pattern
- **AND** it carries a non-negative `score`, `clearedLines`, and `blocks`

#### Scenario: A missing token answers 401

- **GIVEN** a valid import body
- **WHEN** a client posts it without an `Authorization` header
- **THEN** the response status is `401`
- **AND** the server stores no game, session, or high-score row

#### Scenario: A body name fails the schema

- **GIVEN** an import body that carries `name` `Ada`
- **WHEN** a client posts it
- **THEN** the response status is `400`
- **AND** no row enters a table

#### Scenario: An unknown action fails the body

- **GIVEN** a body whose first entry carries the actions `LTX`
- **WHEN** a client posts it
- **THEN** the response status is `400`
- **AND** the message names the actions field

#### Scenario: A level outside the range fails the body

- **GIVEN** a body whose `openingLevel` is `11`
- **WHEN** a client posts it
- **THEN** the response status is `400`

#### Scenario: A client score fails the body

- **GIVEN** a body that carries a `score` key
- **WHEN** a client posts it
- **THEN** the response status is `400`
- **AND** no row enters a table

### Requirement: The import stores the user, the game, and the session

The server SHALL resolve the bearer token to one retained user before it stores
anything. That user SHALL carry the type `human`, and the request SHALL write the
high-score row with the user id, the user name, and that type. A token of an AI
user SHALL answer `403 Forbidden` with the message
`An AI user cannot import a browser session.`. The server SHALL NOT create a user
for an import and SHALL NOT read a name from the body.

The server SHALL store one game row with the imported piece ids, and one session
log row with the body's actions. It SHALL retain the game and the session in
memory, so a replay read answers after the import.

The score submission SHALL follow the session log write. A storage failure SHALL
answer `500` and SHALL store no high-score row. A repeated import of one body
SHALL store a second session and SHALL answer `201` again.

#### Scenario: One import leaves one game, one session, and one row

- **GIVEN** an empty store and a token of the user `Ada`
- **WHEN** a client imports one finished game
- **THEN** the store holds one game, one session, and one high-score row for it
- **AND** the row carries the id and the name of `Ada` with type `human`
- **AND** `GET /v1/users` lists the same number of users as before

#### Scenario: A repeat import stores a second session

- **GIVEN** one imported session
- **WHEN** the same body arrives again with the same token
- **THEN** the response status is `201`
- **AND** the new `sessionId` differs from the first
- **AND** the store holds two sessions for that user

#### Scenario: An AI token answers 403

- **GIVEN** a token of a retained AI user
- **WHEN** a client posts a valid import body
- **THEN** the response status is `403`
- **AND** the server stores no game, session, or high-score row

#### Scenario: A failed write answers 500

- **GIVEN** a session repository whose `create` rejects
- **WHEN** a client imports one finished game
- **THEN** the response status is `500`
- **AND** no high-score row exists for that session

### Requirement: The browser sends one import at game over

On the transition of a player session to `game-over`, the client SHALL send one
`POST <origin>/v1/session-imports` while it holds a valid token. The request SHALL
carry `Authorization: Bearer <token>`. The body SHALL carry the session's opening
level, the game's piece ids, and one action string per played piece. The body
SHALL carry no name, because the server takes the player from the token.
`sessionImportEndpoint(origin)` in `apps/pentix-web/src/api/endpoint.ts` SHALL
build the URL, and the origin rule SHALL match the high-score read.

The client SHALL send at most one import for one session id. A guest page SHALL
send no import, and the client SHALL send no import for a demo or a demo-board
session. A `401` answer SHALL delete the stored token and SHALL show the guest
controls.

A failed import SHALL write one `warn` record `Session import failed` with the
endpoint in the context. It SHALL NOT stop the page, a session, or a timer. A
successful import SHALL write no record. The page SHALL NOT wait for the answer
before it shows the game-over screen.

#### Scenario: One finished player game sends one import

- **GIVEN** a signed-in page and a player game that reaches `game-over`
- **WHEN** the phase changes
- **THEN** the client sends one request to `<origin>/v1/session-imports`
- **AND** the request carries `Authorization: Bearer <token>`
- **AND** its body carries the level, the piece ids, and the per-piece actions
- **AND** its body carries no name

#### Scenario: A finished guest game sends no import

- **GIVEN** a guest page and a player game that reaches `game-over`
- **WHEN** the phase changes
- **THEN** the client sends no import
- **AND** the client sends no request to `/v1/session-imports`

#### Scenario: A finished demo sends no import

- **GIVEN** a finished attract demo
- **WHEN** the demo session reaches `game-over`
- **THEN** the client sends no import

#### Scenario: One session sends one request

- **GIVEN** a player game that already sent its import
- **WHEN** the client re-renders the game-over screen
- **THEN** the client sends no second request for that session id

#### Scenario: A rejected token returns the page to guest

- **GIVEN** an import answer of `401`
- **WHEN** the client reads it
- **THEN** `localStorage` holds no token
- **AND** the header shows one `Log in` button

#### Scenario: A failed import keeps the page running

- **GIVEN** a server that answers `500` to the import
- **WHEN** a player game reaches `game-over`
- **THEN** one record carries level `warn` and `Session import failed`
- **AND** the game-over screen stays usable

