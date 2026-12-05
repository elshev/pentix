## MODIFIED Requirements

### Requirement: The browser sends one import at game over

On the transition of a player session to `game-over`, the client SHALL send one `POST <origin>/v1/session-imports`. `sessionImportEndpoint(origin)` in `apps/pentix-web/src/api/endpoint.ts` SHALL build that URL, and the origin rule SHALL match the high-score read. The body SHALL carry the session's opening level, the game's piece ids, and one action string per played piece. The body SHALL carry no player name, because the server takes the player from the bearer token. The client SHALL send at most one import for one player session id.

An attract demo SHALL send no import. A demo-board session SHALL send its one import under the rule of `demo-boards`, which covers both a fresh player board set and a replay.

A failed import SHALL write one `warn` record `Session import failed` with the endpoint in the context. It SHALL NOT stop the page, a session, or a timer. A successful import SHALL write no record. The page SHALL NOT wait for the answer before it shows the game-over screen.

#### Scenario: One finished player game sends one import

- **GIVEN** a player game that reaches `game-over`
- **WHEN** the phase changes
- **THEN** the client sends one request to `<origin>/v1/session-imports`
- **AND** its body carries the level, the piece ids, and the per-piece actions
- **AND** its body carries no name

#### Scenario: A finished attract demo sends no import

- **GIVEN** a finished attract demo
- **WHEN** the demo session reaches `game-over`
- **THEN** the client sends no import

#### Scenario: A demo-board session sends its own import

- **GIVEN** a player-origin board set whose demo board reaches `game-over`
- **WHEN** the phase changes
- **THEN** the client sends one import under the `demo-boards` rule
- **AND** that import is separate from the player session import

#### Scenario: One session sends one request

- **GIVEN** a player game that already sent its import
- **WHEN** the client re-renders the game-over screen
- **THEN** the client sends no second request for that session id

#### Scenario: A failed import keeps the page running

- **GIVEN** a server that answers `500` to the import
- **WHEN** a player game reaches `game-over`
- **THEN** one record carries level `warn` and `Session import failed`
- **AND** the game-over screen stays usable

### Requirement: A demo replay import names its engine

The import body SHALL accept the optional `engineId` of a demo session. A body with `engineId` SHALL also carry `seedColumn`. It SHALL carry the optional `gameId` of a stored game. A body with `engineId` SHALL NOT require an `Authorization` header, because the player is the AI user of that engine. The server SHALL NOT read a token of that body.

With `gameId`, the body SHALL replay the stored game and SHALL follow the replacement rule of `high-scores` for that AI user. Without `gameId`, the server SHALL build one new game from the body `pieceIds`, store it, and run the AI session on it. The new game SHALL follow the same rules as a human body without `gameId`.

`engineId` SHALL name a registered demo engine that owns a retained AI user. An unknown engine, and an engine without a retained AI user, SHALL answer `404 Not Found` with a message that names the engine id. `seedColumn` SHALL hold an integer from `0` to `width - 1` of the game that the body uses, and any other value SHALL answer `400 Bad Request`. A body without `engineId` SHALL NOT carry `seedColumn`, because a human log stores no seed and the store drops every `T` code of a seeded log.

The log of that body SHALL carry `seedColumn` and `openingLevel`. The replay then reproduces the seeded mino and the opening level of the rail board. With `gameId`, the result SHALL follow the replacement rule. Without `gameId`, the result SHALL store the new game, the session, and one AI high-score row. `POST /v1/client-logs` SHALL keep its own contract, and a demo import SHALL write one `Session finished` record with the engine id.

#### Scenario: A rail replay lands on its stored game

- **GIVEN** a stored game `G` and the engine `delphi5` with its AI user
- **WHEN** a client posts the log of a rail replay with `engineId` `delphi5` and `gameId` `G`
- **THEN** the response status is `201`
- **AND** the session log names the AI user of `delphi5`
- **AND** its `seedColumn` equals the body value

#### Scenario: A fresh rail session creates its game

- **GIVEN** the engine `delphi5` with its AI user and a body with no `gameId`
- **WHEN** a client posts the log of a finished rail session
- **THEN** the response status is `201`
- **AND** the store holds one new game built from the body `pieceIds`
- **AND** the session log names the AI user of `delphi5`
- **AND** its `gameId` equals that new game id
- **AND** the AI table holds one row for the session

#### Scenario: The token is not required

- **GIVEN** a demo body and no `Authorization` header
- **WHEN** a client posts it
- **THEN** the response status is `201`
- **AND** the server writes no human high-score row

#### Scenario: An unknown engine answers 404

- **GIVEN** a demo body whose `engineId` is `no-such-engine`
- **WHEN** a client posts it
- **THEN** the response status is `404`
- **AND** the store holds no session of that body

#### Scenario: An engine without a seed fails the body

- **GIVEN** a body that carries `engineId` and no `seedColumn`
- **WHEN** a client posts it
- **THEN** the response status is `400`
- **AND** no row enters a table

#### Scenario: A seed outside the board fails the body

- **GIVEN** a game of width `12` and a body with `seedColumn` `12`
- **WHEN** a client posts it with `gameId` `G`
- **THEN** the response status is `400`
