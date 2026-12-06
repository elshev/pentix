## RENAMED Requirements

- FROM: `### Requirement: Stored session logs come from imports and demo runs`
- TO: `### Requirement: Stored session logs come from human imports`

## MODIFIED Requirements

### Requirement: A stored session log is readable for replay

`GET /v1/games/{gameId}/replays` SHALL return the stored game of `gameId` and
each of its stored human session logs as per-piece action strings without
changing it. The body SHALL carry `game` and `bestSessions`.

`game` SHALL carry `id`, `name`, `width`, `height`, `board`, and `pieceIds`.
`board` SHALL be one row-major line of `width * height` characters. The
character `1` marks an occupied cell, and `0` marks a free cell. `pieceIds`
SHALL be a base64 string with one byte per piece id in stored order. `game`
SHALL NOT carry a JSON number array.

`bestSessions` SHALL hold only sessions with status `game-over`, whose `gameId`
matches `game.id`, and that hold a stored action log. A statistics-only AI
session SHALL NOT enter the list, because it has no per-piece actions to return.
Each entry SHALL carry `sessionId`, `userId`, `name`, `engineId` when the user
has one, `type`, `level` when the log has one, `seedColumn` when the log has one,
`score`, `clearedLines`, `blocks`, `achievedAt`, and `actions`. `name` SHALL be
the retained user name, or the user id when the user is no longer retained.
`type` SHALL be the retained user type, or `human` when the user is no longer
retained.

`actions` SHALL be an array of action strings. Entry `i` SHALL hold the actions
of the piece at index `i` of `game.pieceIds`, so an entry SHALL NOT repeat a
piece id. A human entry SHALL keep every recorded `T` code.

The list SHALL order by `score` descending, then `achievedAt` ascending, then
`sessionId` ascending. `achievedAt` SHALL be the stored high-score row value
when that row exists, and the UUIDv7 timestamp of the session id otherwise. The
list SHALL hold at most `bestSessionCount` entries. The optional
`bestSessionCount` query parameter SHALL default to `9` and SHALL accept an
integer from `1` to `32`. A session that the lifecycle holds without a log SHALL
NOT enter the list.

A human game on the same piece sequence SHALL use `POST /v1/game-sessions` with
the returned `game.id`. The new session SHALL start from the stored game board
and piece sequence, and it SHALL carry a new session id. A replay read SHALL
NOT append an action, rewrite a log, or change a game.

An unknown game id SHALL answer `404 Not Found` with a message that names the
game id. A game id that is not a UUIDv7 value and a `bestSessionCount` outside
`1` to `32` SHALL answer `400 Bad Request` with a message that names the
accepted value. A stored game with no finished human log SHALL answer `200 OK`
with an empty `bestSessions` array.

#### Scenario: The returned actions match the store

- **GIVEN** a stored human log whose pieces hold `pieceId` `3` with actions
  `LCTT` and `pieceId` `7` with actions `HRT`
- **WHEN** a client reads the replay of its game
- **THEN** `game.pieceIds` decodes to `3` and `7` in that order
- **AND** its `actions` array holds `LCTT` and `HRT` in that order
- **AND** those strings are the stored actions

#### Scenario: A human log keeps its opening fields

- **GIVEN** an imported human log with `level` `6`
- **WHEN** a client reads the replay of its game
- **THEN** its entry carries `level` `6`
- **AND** it carries no `seedColumn`

#### Scenario: A human log keeps its ticks

- **GIVEN** a stored human log whose first piece holds actions `LTT`
- **WHEN** a client reads the replay of its game
- **THEN** its entry carries no `seedColumn`
- **AND** its first action string is `LTT`

#### Scenario: A statistics-only AI session stays out

- **GIVEN** a game whose best finished session is an AI session result without a
  log
- **WHEN** a client reads `GET /v1/games/{gameId}/replays`
- **THEN** the response status is `200`
- **AND** `bestSessions` holds no entry of that AI session
- **AND** the game still answers

#### Scenario: A human replay opens on the stored game

- **GIVEN** a replay response that carries game `G`
- **WHEN** a human user starts a session with `POST /v1/game-sessions` and
  `gameId` `G`
- **THEN** the new session reports `gameId` `G`
- **AND** its board equals the board that `game.board` encodes
- **AND** its session id differs from every listed session id

#### Scenario: A replay read appends nothing

- **GIVEN** a stored log with `pieces` of length `12`
- **WHEN** a client reads the replay of its game
- **THEN** the stored log still holds `12` entries
- **AND** every action string stays unchanged

#### Scenario: The count bounds the list

- **GIVEN** nine finished human sessions on one game
- **WHEN** a client sends `GET /v1/games/G/replays?bestSessionCount=3`
- **THEN** `bestSessions` holds three entries
- **AND** they are the three highest scores in table order

#### Scenario: An unknown game answers 404

- **GIVEN** a running server with no stored game `X`
- **WHEN** a client sends `GET /v1/games/X/replays`
- **THEN** the response status is `404`
- **AND** the message names game id `X`

#### Scenario: A malformed request answers 400

- **GIVEN** a running server
- **WHEN** a client reads a replay with a non-UUIDv7 id, or with
  `bestSessionCount` of `0`, `33`, or `1.5`
- **THEN** the response status is `400`
- **AND** the message names the accepted value

### Requirement: Stored session logs come from human imports

The server SHALL NOT append an action code to a session log for an HTTP request. `POST /v1/game-sessions` SHALL create an empty log for a live session, and `POST /v1/game-sessions/{id}/next-piece` SHALL change the session and SHALL append no action. `POST /v1/session-imports` SHALL store the imported human log with its `level`.

An AI import and a finished demo run SHALL store a statistics-only session
result and SHALL NOT store an action log. The AI result SHALL carry the
statistics, status, opening level, and seed column that the replay derived. A
stored human log SHALL still replay to the state that its writer recorded.

The action alphabet, the compact demo expansion, the stored log form, and the
replay rules SHALL stay unchanged for a human log.

#### Scenario: A new session holds an empty log

- **GIVEN** a running `PentixServer` and one retained human user
- **WHEN** a client sends `POST /v1/game-sessions`
- **THEN** the stored log of the new session holds no piece entry

#### Scenario: Next-piece appends no action

- **GIVEN** a retained session whose log is empty
- **WHEN** a client sends `POST /v1/game-sessions/{id}/next-piece`
- **THEN** the stored log still holds no piece entry

#### Scenario: A human import stores its log

- **GIVEN** a signed-in human user and a body with two action strings
- **WHEN** the client sends `POST /v1/session-imports`
- **THEN** the stored log holds those two action strings
- **AND** it carries the body's `level`
- **AND** it carries no `seedColumn`

#### Scenario: An AI import stores no log

- **GIVEN** a finished rail session with an `engineId` and a `seedColumn`
- **WHEN** the client sends `POST /v1/session-imports`
- **THEN** the store holds one statistics-only session result
- **AND** it holds no action string for that session
- **AND** the replay read of the game lists no entry of that session

#### Scenario: A demo run stores no log

- **GIVEN** a completed demo run of one engine
- **WHEN** the run finishes
- **THEN** the store holds one statistics-only session result
- **AND** it holds no action string for that session
