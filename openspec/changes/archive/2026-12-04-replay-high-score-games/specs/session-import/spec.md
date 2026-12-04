## ADDED Requirements

### Requirement: A replay import names a stored game

`POST /v1/session-imports` SHALL accept an optional `gameId` on the body of a
finished game. `gameId` SHALL hold a UUIDv7 string. The body SHALL keep
`openingLevel`, `pieceIds`, and `pieces`, and an unknown key SHALL still fail the
body.

A body with `gameId` SHALL name a game that the lifecycle retains. An unknown game
SHALL answer `404 Not Found` with a message that names the game id. The stored ids
of that game SHALL be a prefix of the body `pieceIds`. A body whose first entries
differ SHALL answer `400 Bad Request` with the message
`Replay piece ids do not match the stored game.` A body that names the same game
SHALL therefore replay the stored piece sequence. That body MAY continue the
sequence when the player outlasts the stored session. The server SHALL extend the
stored game to the body ids and SHALL save the game row when it grows.

The replay SHALL use the stored game, so the session log SHALL carry that `gameId`,
the body `openingLevel`, and one entry per body piece. The result SHALL follow the
replacement rule of `high-scores` for the user of the bearer token.

A replay that stores a session SHALL answer `201 Created`. A replay that stores
nothing SHALL answer `200 OK`, because it wrote no row. Both answers SHALL carry
`sessionId`, `score`, `clearedLines`, `blocks`, and `stored`, and the stored answer
SHALL carry `replacedSessionId` when it replaced a session. A body without `gameId`
SHALL answer `201` with `stored` `true` as before.

A body that does not reach `game-over` SHALL still answer `409 Conflict` with
`Imported session did not reach game over.`, and it SHALL write nothing.

#### Scenario: A replay lands on the stored game

- **GIVEN** a stored game `G` of `40` piece ids and a signed-in player
- **WHEN** the player posts the log of a replay of `G` with `gameId` `G`
- **THEN** the response status is `201`
- **AND** the body carries `stored` `true`
- **AND** its `sessionId` names a session of `G`
- **AND** `GET /v1/high-scores/{sessionId}/replay` answers that session

#### Scenario: A different sequence answers 400

- **GIVEN** a stored game `G` whose first piece id is `3`
- **WHEN** a client posts a body with `gameId` `G` and a `pieceIds` list that starts with `5`
- **THEN** the response status is `400`
- **AND** the message is `Replay piece ids do not match the stored game.`
- **AND** the store holds no session of that body

#### Scenario: A longer play extends the stored game

- **GIVEN** a stored game `G` of `40` ids and a replay whose log plays `52` pieces
- **WHEN** a client posts that body with `52` piece ids
- **THEN** the store keeps the game `G`
- **AND** its piece sequence holds `52` ids, with the first `40` unchanged

#### Scenario: An unknown game answers 404

- **GIVEN** a valid replay body whose `gameId` names no retained game
- **WHEN** a client posts it
- **THEN** the response status is `404`
- **AND** the store holds no new game, session, or row

#### Scenario: A weaker replay writes nothing

- **GIVEN** a player whose best session of `G` carries the score `900`
- **WHEN** the replay of `G` ends with the score `700`
- **THEN** the response status is `200`
- **AND** the body carries `stored` `false`
- **AND** the store holds no session of that replay

### Requirement: A demo replay import names its engine

The import body SHALL accept the optional `engineId` of a demo replay. A body with
`engineId` SHALL also carry `gameId` and `seedColumn`, and it SHALL NOT require an
`Authorization` header, because the player is the AI user of that engine. The
server SHALL NOT read a token of that body.

`engineId` SHALL name a registered demo engine that owns a retained AI user. An
unknown engine, and an engine without a retained AI user, SHALL answer `404 Not
Found` with a message that names the engine id. `seedColumn` SHALL hold an integer
from `0` to `width - 1` of the stored game, and any other value SHALL answer
`400 Bad Request`. A body without `engineId` SHALL NOT carry `seedColumn`, because a
human log stores no seed and the store drops every `T` code of a seeded log.

The log of that body SHALL carry `seedColumn` and `openingLevel`. The replay then
reproduces the seeded mino and the opening level of the rail board. The result
SHALL follow the replacement rule of `high-scores` for that AI user. A rail board
therefore replaces its stored result of that game when its replay scores higher. It
writes nothing when the replay scores equal or lower. `POST /v1/client-logs`
SHALL keep its own contract, and a demo replay import SHALL write one `Session
finished` record with the engine id.

#### Scenario: A rail session lands under its engine user

- **GIVEN** a stored game `G` and the engine `delphi5` with its AI user
- **WHEN** a client posts the log of a rail replay with `engineId` `delphi5`
- **THEN** the response status is `201`
- **AND** the session log names the AI user of `delphi5`
- **AND** its `seedColumn` equals the body value

#### Scenario: The token is not required

- **GIVEN** a demo replay body and no `Authorization` header
- **WHEN** a client posts it
- **THEN** the response status is `201`
- **AND** the server writes no human high-score row

#### Scenario: An unknown engine answers 404

- **GIVEN** a demo replay body whose `engineId` is `no-such-engine`
- **WHEN** a client posts it
- **THEN** the response status is `404`
- **AND** the store holds no session of that body

#### Scenario: An engine without a game fails the body

- **GIVEN** a body that carries `engineId` and no `gameId`
- **WHEN** a client posts it
- **THEN** the response status is `400`
- **AND** no row enters a table

#### Scenario: A seed outside the board fails the body

- **GIVEN** a stored game `G` of width `12` and a body with `seedColumn` `12`
- **WHEN** a client posts it with `gameId` `G`
- **THEN** the response status is `400`
