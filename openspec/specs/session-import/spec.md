# session-import Specification

## Purpose
TBD - created by archiving change import-finished-session. Update Purpose after archive.
## Requirements
### Requirement: The import body names one finished game

`POST /v1/session-imports` SHALL accept a JSON body with `name`, `openingLevel`, `pieceIds`, and `pieces`. `name` SHALL hold `1` to `40` characters after a trim. `openingLevel` SHALL hold an integer from `1` to `10`. `pieceIds` SHALL hold `2` to `400` integers, each a piece id of the shared catalog. `pieces` SHALL hold `1` to `399` entries, and entry `n` SHALL belong to `pieceIds[n]`. `pieces` SHALL hold fewer entries than `pieceIds`, so the replay needs no random piece for the spawn after the last played piece.

Each entry SHALL carry `actions`, a string of `1` to `200` characters. Each character SHALL be one of `T`, `L`, `R`, `C`, `A`, or `H`. A soft-drop code SHALL not appear. The body SHALL carry no board, score, level statistic, or line count, and an unknown key SHALL fail the body.

A valid body SHALL answer `201 Created` with `sessionId`, `score`, `clearedLines`, and `blocks`. `sessionId` SHALL be a UUIDv7 string. A body outside this rule SHALL answer `400 Bad Request` with a message that names the field, and the response content type SHALL be `application/json`.

#### Scenario: A valid body answers 201

- **GIVEN** a running server and a finished game of three pieces
- **WHEN** a client posts the body of that game
- **THEN** the response status is `201`
- **AND** its `sessionId` matches the UUIDv7 pattern
- **AND** it carries a non-negative `score`, `clearedLines`, and `blocks`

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

### Requirement: The server derives the result by replay

`apps/pentix-server/src/session-imports.ts` SHALL build an empty game at the stored board size with the body's `pieceIds`. It SHALL apply the recorded actions in order through `replayPentixGameSession`, and it SHALL open the session at `openingLevel`. The board, the statistics, and the status SHALL come from that replay alone, because the body carries no result value.

A replay that does not reach `game-over` SHALL answer `409 Conflict` with the message `Imported session did not reach game over.` A log that replays to `game-over` SHALL carry the derived `score`, `clearedLines`, and `blocks`. The stored session SHALL then equal the replayed session.

#### Scenario: A replay reproduces the play

- **GIVEN** a game whose log places three pieces and ends
- **WHEN** the server imports it
- **THEN** the stored session board equals the replayed board
- **AND** its statistics equal the replayed statistics
- **AND** its `status` is `game-over`

#### Scenario: An unfinished log fails the import

- **GIVEN** a log whose replay leaves the session `active`
- **WHEN** a client posts it
- **THEN** the response status is `409`
- **AND** the message is `Imported session did not reach game over.`
- **AND** the server stores no session, game, or row

### Requirement: The import stores the user, the game, and the session

The server SHALL find a human user whose name matches the body `name` without a case difference. It SHALL create that user when none matches. It SHALL store one game row with the imported piece ids, and one session log row with the body's actions. It SHALL retain the game and the session in memory, so a replay read answers after the import.

The score submission SHALL follow the session log write. A storage failure SHALL answer `500` and SHALL store no high-score row. A repeated import of one body SHALL store a second session and SHALL answer `201` again.

#### Scenario: One import leaves one game, one session, and one row

- **GIVEN** an empty store
- **WHEN** a client imports one finished game
- **THEN** the store holds one game, one session, and one high-score row for it
- **AND** the row names the body's `name` with type `human`

#### Scenario: A repeat import stores a second session

- **GIVEN** one imported session
- **WHEN** the same body arrives again
- **THEN** the response status is `201`
- **AND** the new `sessionId` differs from the first
- **AND** the store holds two sessions for that name

#### Scenario: A failed write answers 500

- **GIVEN** a session repository whose `create` rejects
- **WHEN** a client imports one finished game
- **THEN** the response status is `500`
- **AND** no high-score row exists for that session

### Requirement: The import fills the human table

After a `201` answer, `GET /v1/high-scores?type=human` SHALL list the imported row, and `GET /v1/high-scores?type=both` SHALL list it in one rank order with the AI rows. The row SHALL carry the derived score and the user name. The endpoint SHALL answer from the in-memory table that the submission updated.

#### Scenario: The table shows the imported run

- **GIVEN** an import that answers `201` with score `1200`
- **WHEN** a client reads `GET /v1/high-scores?type=human`
- **THEN** the table lists one row with score `1200`
- **AND** its name equals the imported `name`

#### Scenario: The both read includes it

- **GIVEN** one imported human row and one AI row
- **WHEN** a client reads `GET /v1/high-scores?type=both`
- **THEN** the answer holds both rows in one order

### Requirement: The browser records the player's action log

`apps/pentix-web/src/engine/gameReducer.ts` SHALL keep one action entry for each applied operation of a player session. An entry SHALL be `L`, `R`, `C`, `A`, `H`, or `T`. The reducer SHALL group the entries by piece, in the order the pieces spawned, and it SHALL keep the piece ids in the same order. It SHALL keep the session's opening level. A move or a rotation that the board blocks SHALL add no entry. The log SHALL start again on every new player session, so a start, a restart, and a level restart each open an empty log. The reducer SHALL record nothing for an attract demo or a demo board.

#### Scenario: The log follows the played moves

- **GIVEN** a player session that moves left, rotates clockwise, and drops one piece
- **WHEN** the client reads the player log
- **THEN** the first entry carries the actions of that piece in that order
- **AND** it carries the session's opening level and the piece ids

#### Scenario: A blocked move adds no entry

- **GIVEN** a player session with the active piece against the left wall
- **WHEN** the player moves left
- **THEN** the log holds no new entry

#### Scenario: A restart clears the log

- **GIVEN** a player session with recorded entries
- **WHEN** the player restarts the game
- **THEN** the log holds no entry

#### Scenario: The demo records nothing

- **GIVEN** an attract demo with recorded auto-play
- **WHEN** the client reads the player log
- **THEN** the log holds only the entries of the last player session

### Requirement: The browser sends one import at game over

On the transition of a player session to `game-over`, the client SHALL send one `POST <origin>/v1/session-imports`. `sessionImportEndpoint(origin)` in `apps/pentix-web/src/api/endpoint.ts` SHALL build that URL, and the origin rule SHALL match the high-score read. The body SHALL carry the player name, the session's opening level, the game's piece ids, and one action string per played piece. The client SHALL send at most one import for one session id and SHALL send no import for a demo or a demo-board session.

A failed import SHALL write one `warn` record `Session import failed` with the endpoint in the context. It SHALL NOT stop the page, a session, or a timer. A successful import SHALL write no record. The page SHALL NOT wait for the answer before it shows the game-over screen.

#### Scenario: One finished player game sends one import

- **GIVEN** a player game that reaches `game-over`
- **WHEN** the phase changes
- **THEN** the client sends one request to `<origin>/v1/session-imports`
- **AND** its body carries the name, the level, the piece ids, and the per-piece actions

#### Scenario: A finished demo sends no import

- **GIVEN** a finished attract demo
- **WHEN** the demo session reaches `game-over`
- **THEN** the client sends no import

#### Scenario: One session sends one request

- **GIVEN** a player game that already sent its import
- **WHEN** the client re-renders the game-over screen
- **THEN** the client sends no second request for that session id

#### Scenario: A failed import keeps the page running

- **GIVEN** a server that answers `500` to the import
- **WHEN** a player game reaches `game-over`
- **THEN** one record carries level `warn` and `Session import failed`
- **AND** the game-over screen stays usable

