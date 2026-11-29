## MODIFIED Requirements

### Requirement: PentixServer serves the high-score endpoint

`GET /v1/high-scores` SHALL require a `type` query parameter with the value
`ai` or `human`. It SHALL return `200 OK` with an object that carries `type`
and `scores`. `scores` SHALL be an array in table order, and each entry SHALL
be one array of four positions and SHALL NOT carry a property name. Position
`0` SHALL hold the session id as its UUIDv7 string. Position `1` SHALL hold the
name. Position `2` SHALL hold the score as an integer. Position `3` SHALL hold
the achievement date as base64 of its `6`-byte big-endian Unix millisecond
count. The array SHALL be empty when the table holds no row for that type. A
missing `type` value, a repeated `type` value, or another value SHALL return
`400 Bad Request` with the message
`High score type must be one of: ai, human.` The response content type SHALL
be `application/json`. The endpoint SHALL be read-only.

#### Scenario: A client reads the human table

- **GIVEN** a human table with rows of `1200` and `800`
- **WHEN** a client sends `GET /v1/high-scores?type=human`
- **THEN** the response status is `200`
- **AND** the body carries `type` `human`
- **AND** its `scores` array lists `1200` before `800`

#### Scenario: Each entry holds the four positions in order

- **GIVEN** a stored human row for session `S` with name `Ada`, score `1200`,
  and date `2026-11-29T10:00:00.000Z`
- **WHEN** a client sends `GET /v1/high-scores?type=human`
- **THEN** its only entry holds `4` positions
- **AND** position `0` is session id `S`
- **AND** position `1` is `Ada` and position `2` is `1200`
- **AND** position `3` decodes to `1795946400000`

#### Scenario: A client reads the AI table

- **GIVEN** AI rows from demo sessions
- **WHEN** a client sends `GET /v1/high-scores?type=ai`
- **THEN** the body carries `type` `ai`
- **AND** every entry names an AI user
- **AND** no human row appears

#### Scenario: An empty table returns an empty list

- **GIVEN** a server with no finished session
- **WHEN** a client sends `GET /v1/high-scores?type=ai`
- **THEN** the response status is `200`
- **AND** its `scores` array is empty

#### Scenario: The server rejects a bad filter

- **GIVEN** a running server
- **WHEN** a client sends `GET /v1/high-scores`, `GET /v1/high-scores?type=bot`,
  or `GET /v1/high-scores?type=ai&type=human`
- **THEN** the response status is `400`
- **AND** the message is `High score type must be one of: ai, human.`
- **AND** the response content type is `application/json`

#### Scenario: A read changes nothing

- **GIVEN** a server that holds users, games, sessions, and high-score rows
- **WHEN** a client sends both valid high-score requests
- **THEN** no user, game, session, demo run, or high-score row changes

## REMOVED Requirements

### Requirement: One high-score row expands to its game and its best sessions

**Reason**: The detail read returns the score and the statistics only. The
stored game and the action strings move to `GET /v1/games/{gameId}/replays`,
which serves a replay or a watched game.

**Migration**: Read `gameId` from `GET /v1/high-scores/{sessionId}`. Then send
`GET /v1/games/{gameId}/replays` with that value. The replay body carries the
compact `game` and the per-piece `actions` that the detail returned before.

## ADDED Requirements

### Requirement: One high-score row expands to its statistics and its best sessions

`GET /v1/high-scores/{sessionId}` SHALL return `200 OK` with `sessionId`,
`name`, `score`, `achievedAt`, `type`, `gameId`, `statistics`, and
`bestSessions`. The body SHALL NOT carry a `game` field.

`statistics` SHALL carry `score`, `level`, `clearedLines`, `blocks`, and
`actions`. It SHALL NOT carry `pieceCounts`.

`bestSessions` SHALL hold only sessions with status `game-over` whose `gameId`
matches the row's session. Each entry SHALL carry `sessionId`, `userId`, `name`,
`type`, `score`, `clearedLines`, `blocks`, and `achievedAt`. An entry SHALL NOT
carry `actions`, `engineId`, `level`, or `seedColumn`. `name` SHALL be the
retained user name, or the user id when the user is no longer retained. `type`
SHALL be the retained user type, or `human` when the user is no longer
retained.

The list SHALL order by `score` descending, then `achievedAt` ascending, then
`sessionId` ascending. `achievedAt` SHALL be the stored high-score row value
when that row exists, and the UUIDv7 timestamp of the session id otherwise. The
list SHALL hold at most `bestSessionCount` entries. The optional
`bestSessionCount` query parameter SHALL default to `9` and SHALL accept an
integer from `1` to `32`.

A missing high-score row and a row without a stored session log SHALL answer
`404 Not Found` with a message that names the session id. A session id that is
not a UUIDv7 value and a `bestSessionCount` outside `1` to `32` SHALL answer
`400 Bad Request` with a message that names the accepted value. A request SHALL
NOT create, update, or remove a high-score row, session log, game, or user.

#### Scenario: A client expands one row

- **GIVEN** a human high-score row for session `S` with score `1200` on game `G`
- **WHEN** a client sends `GET /v1/high-scores/S`
- **THEN** the response status is `200`
- **AND** it carries `sessionId` `S`, score `1200`, and `gameId` `G`
- **AND** its `statistics` reports score `1200`
- **AND** its `statistics` carries no `pieceCounts` field
- **AND** the body carries no `game` field

#### Scenario: Best sessions come from the same game

- **GIVEN** finished sessions `S1`, `S2`, and `S3` on game `G` and finished
  session `S4` on another game
- **WHEN** a client reads the detail of `S1`
- **THEN** `bestSessions` holds `S1`, `S2`, and `S3`
- **AND** no entry names `S4`

#### Scenario: The best sessions rank like the table

- **GIVEN** three finished sessions on one game with scores `800`, `1200`, and
  `1200`, where the two `1200` rows carry dates `D2` and `D1`
- **WHEN** a client reads the detail with the default count
- **THEN** the entry with date `D1` comes first
- **AND** the entry with date `D2` comes second
- **AND** the entry with score `800` comes last

#### Scenario: The count bounds the list

- **GIVEN** nine finished sessions on one game
- **WHEN** a client sends `GET /v1/high-scores/S?bestSessionCount=3`
- **THEN** `bestSessions` holds three entries
- **AND** they are the three highest scores in table order

#### Scenario: A best-session entry carries no replay data

- **GIVEN** a stored demo session with level `9`, seed column `7`, and a
  retained user with engine id `corner-ai`
- **WHEN** a client reads its high-score detail
- **THEN** its entry carries `type` `ai`
- **AND** it carries no `actions`, no `engineId`, no `level`, and no
  `seedColumn`

#### Scenario: A missing row or log answers 404

- **GIVEN** a server whose table holds no row for session `X`, and a row `Y`
  whose stored log is absent
- **WHEN** a client reads the detail of `X` or `Y`
- **THEN** each response status is `404`
- **AND** the message names the requested session id

#### Scenario: A malformed request answers 400

- **GIVEN** a running server
- **WHEN** a client reads a detail with a non-UUIDv7 id, or with
  `bestSessionCount` of `0`, `33`, or `1.5`
- **THEN** the response status is `400`
- **AND** the message names the accepted value
