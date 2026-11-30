## MODIFIED Requirements

### Requirement: PentixServer serves the high-score endpoint

`GET /v1/high-scores` SHALL require a `type` query parameter with the value `ai`, `human`, or `both`. It SHALL return `200 OK` with an object that carries `type` and `scores`. `scores` SHALL be an array in table order, and each entry SHALL be one array of five positions and SHALL NOT carry a property name. Position `0` SHALL hold the session id as its UUIDv7 string. Position `1` SHALL hold the name. Position `2` SHALL hold the score as an integer. Position `3` SHALL hold the achievement date as base64 of its `6`-byte big-endian Unix millisecond count. Position `4` SHALL hold the user type as `human` or `ai`.

A `type` of `both` SHALL answer with one `scores` list that holds the rows of both tables. That list SHALL order by `score` descending, then `achievedAt` ascending, then `sessionId` ascending. It SHALL hold at most `2000` rows, because each table keeps its own `1000` rows. A `type` of `ai` or `human` SHALL answer with the rows of that one table, and each entry SHALL repeat that type at position `4`.

`scores` SHALL be empty when the requested tables hold no row. A missing `type` value, a repeated `type` value, or another value SHALL return `400 Bad Request` with the message `High score type must be one of: ai, both, human.` The response content type SHALL be `application/json`. The endpoint SHALL be read-only.

#### Scenario: A client reads the human table

- **GIVEN** a human table with rows of `1200` and `800`
- **WHEN** a client sends `GET /v1/high-scores?type=human`
- **THEN** the response status is `200`
- **AND** the body carries `type` `human`
- **AND** its `scores` array lists `1200` before `800`
- **AND** every entry holds `human` at position `4`

#### Scenario: Each entry holds the five positions in order

- **GIVEN** a stored human row for session `S` with name `Ada`, score `1200`,
  and date `2026-11-29T10:00:00.000Z`
- **WHEN** a client sends `GET /v1/high-scores?type=human`
- **THEN** its only entry holds `5` positions
- **AND** position `0` is session id `S`
- **AND** position `1` is `Ada` and position `2` is `1200`
- **AND** position `3` decodes to `1795946400000`
- **AND** position `4` is `human`

#### Scenario: A client reads the AI table

- **GIVEN** AI rows from demo sessions
- **WHEN** a client sends `GET /v1/high-scores?type=ai`
- **THEN** the body carries `type` `ai`
- **AND** every entry names an AI user and carries `ai` at position `4`
- **AND** no human row appears

#### Scenario: A client reads both tables in one request

- **GIVEN** human rows of `1200` and `800` and an AI row of `1100`
- **WHEN** a client sends `GET /v1/high-scores?type=both`
- **THEN** the response status is `200`
- **AND** the body carries `type` `both`
- **AND** its `scores` array lists `1200`, `1100`, and `800`
- **AND** each entry carries its own type at position `4`

#### Scenario: The both list orders by date and then session id

- **GIVEN** one human row and one AI row with score `900`, where the human row
  carries the earlier date
- **WHEN** a client sends `GET /v1/high-scores?type=both`
- **THEN** the human row comes first
- **AND** two rows with one date order by session id

#### Scenario: An empty table returns an empty list

- **GIVEN** a server with no finished session
- **WHEN** a client sends `GET /v1/high-scores?type=both`
- **THEN** the response status is `200`
- **AND** its `scores` array is empty

#### Scenario: The server rejects a bad filter

- **GIVEN** a running server
- **WHEN** a client sends `GET /v1/high-scores`, `GET /v1/high-scores?type=bot`,
  or `GET /v1/high-scores?type=ai&type=human`
- **THEN** the response status is `400`
- **AND** the message is `High score type must be one of: ai, both, human.`
- **AND** the response content type is `application/json`

#### Scenario: A read changes nothing

- **GIVEN** a server that holds users, games, sessions, and high-score rows
- **WHEN** a client sends the three valid high-score requests
- **THEN** no user, game, session, demo run, or high-score row changes
