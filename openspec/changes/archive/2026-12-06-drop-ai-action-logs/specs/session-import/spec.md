## MODIFIED Requirements

### Requirement: A demo replay import names its engine

The import body SHALL accept the optional `engineId` of a demo session. A body
with `engineId` SHALL also carry `seedColumn`. It SHALL carry the optional
`gameId` of a stored game. A body with `engineId` SHALL NOT require an
`Authorization` header, because the player is the AI user of that engine. The
server SHALL NOT read a token of that body.

With `gameId`, the body SHALL replay the stored game and SHALL follow the
replacement rule of `high-scores` for that AI user. Without `gameId`, the server
SHALL build one new game from the body `pieceIds`, store it, and run the AI
session on it. The new game SHALL follow the same rules as a human body without
`gameId`.

`engineId` SHALL name a registered demo engine that owns a retained AI user. An
unknown engine, and an engine without a retained AI user, SHALL answer
`404 Not Found` with a message that names the engine id. `seedColumn` SHALL hold
an integer from `0` to `width - 1` of the game that the body uses, and any other
value SHALL answer `400 Bad Request`. A body without `engineId` SHALL NOT carry
`seedColumn`, because a human import stores an action log with no seed.

The server SHALL derive the finished statistics by replaying the body actions
with `seedColumn` and `openingLevel` applied. It SHALL store one AI session
result that carries the session id, the AI user, the game id, the opening level,
the seed column, the status `game-over`, and those statistics. It SHALL NOT store
the action log or its action strings. With `gameId`, the result SHALL follow the
replacement rule. Without `gameId`, the result SHALL store the new game, the
statistics-only session result, and one AI high-score row. `POST /v1/client-logs`
SHALL keep its own contract, and a demo import SHALL write one `Session finished`
record with the engine id.

#### Scenario: A rail replay lands on its stored game

- **GIVEN** a stored game `G` and the engine `delphi5` with its AI user
- **WHEN** a client posts the log of a rail replay with `engineId` `delphi5` and
  `gameId` `G`
- **THEN** the response status is `201`
- **AND** the session result names the AI user of `delphi5`
- **AND** its `seedColumn` equals the body value
- **AND** the store holds no action string for that session

#### Scenario: A fresh rail session creates its game

- **GIVEN** the engine `delphi5` with its AI user and a body with no `gameId`
- **WHEN** a client posts the log of a finished rail session
- **THEN** the response status is `201`
- **AND** the store holds one new game built from the body `pieceIds`
- **AND** the session result names the AI user of `delphi5`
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
