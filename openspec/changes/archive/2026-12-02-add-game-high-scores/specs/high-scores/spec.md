## ADDED Requirements

### Requirement: The read ranks one game's high scores per user

`GET /v1/high-scores/{sessionId}/game` SHALL require a `type` query parameter with the value `ai`, `human`, or `both`. It SHALL answer `200 OK` with an object that carries `gameId`, `type`, and `scores`.

`scores` SHALL hold the compact entries that the list read defines. Each entry holds five positions: the session id, the name, the score, the base64 achievement date, and the user type. `scores` SHALL hold at most `GAME_HIGH_SCORE_ROW_COUNT` entries, and that constant SHALL be `20`.

The read SHALL resolve the stored session of `sessionId`, and that session SHALL have status `game-over` and a stored log. It SHALL rank every finished session of the same game. The order SHALL be `score` descending, then `achievedAt` ascending, then `sessionId` ascending. It SHALL then keep the rows of the requested type. A `human` read SHALL keep human rows, an `ai` read SHALL keep AI rows, and a `both` read SHALL keep both. A session of a user that is no longer retained SHALL count as `human`. Its name SHALL be the user id, as the detail read does.

The read SHALL keep one row per `userId`. It SHALL keep the first row of each user in the ranked list. That row carries the user's best score, and a tie SHALL follow the rank rule. The `20`-row cap SHALL apply after the dedupe.

`achievedAt` SHALL be the stored high-score row value when that row exists, and the UUIDv7 timestamp of the session id otherwise. A session with neither value SHALL be skipped. A missing high-score row for `sessionId` SHALL NOT fail the read, because this ranking reads the sessions.

A missing `type`, a repeated `type`, or another value SHALL answer `400 Bad Request`. Its message SHALL be `High score type must be one of: ai, both, human.` A session id that is not a UUIDv7 value SHALL answer `400 Bad Request`. An unknown session, an unfinished session, a session without a stored log, and a session whose game is absent SHALL answer `404 Not Found`. The message SHALL name the session id.

The read SHALL answer from lifecycle memory. It SHALL NOT read a repository, and it SHALL NOT change a stored high-score row, session log, game, or user.

#### Scenario: The game lists its best sessions

- **GIVEN** finished sessions on game `G` with the scores `1200`, `900`, and `700`
- **WHEN** a client reads the game of the `1200` session with `type=human`
- **THEN** the body carries `gameId` `G`
- **AND** its `scores` list the entries in the order `1200`, `900`, `700`

#### Scenario: One user holds one row

- **GIVEN** three finished sessions of user `U` on one game with the scores `900`, `1200`, and `600`
- **WHEN** a client reads the game
- **THEN** the list holds one entry of user `U`
- **AND** that entry carries the score `1200`

#### Scenario: A tie keeps the first ranked row

- **GIVEN** two sessions of user `U` with the score `900` and the dates `D2` and `D1`
- **WHEN** a client reads the game
- **THEN** the kept entry carries the date `D1`

#### Scenario: The cap follows the dedupe

- **GIVEN** a game with `21` distinct users and `30` finished sessions
- **WHEN** a client reads the game
- **THEN** the list holds `20` entries
- **AND** each entry names a distinct user

#### Scenario: A weak session still joins its game

- **GIVEN** a finished session of game `G` whose score is below every row of the global table
- **WHEN** a client reads the game of another finished session of `G`
- **THEN** the weak session appears in `scores`

#### Scenario: The human filter drops the AI rows

- **GIVEN** a game with two human rows and three AI rows
- **WHEN** a client sends `GET /v1/high-scores/{sessionId}/game?type=human`
- **THEN** the body carries `type` `human`
- **AND** every entry carries `human` at position `4`
- **AND** no AI row appears

#### Scenario: The both filter ranks one list

- **GIVEN** a human row of `1200` and an AI row of `1100`
- **WHEN** a client sends `type=both`
- **THEN** the list holds `1200` before `1100`
- **AND** each entry carries its own type at position `4`

#### Scenario: An AI read keeps the AI rows

- **GIVEN** a game with two human rows and three AI rows
- **WHEN** a client sends `type=ai`
- **THEN** the list holds three entries
- **AND** every entry carries `ai` at position `4`

#### Scenario: A deleted user counts as human

- **GIVEN** a finished session whose user is no longer retained
- **WHEN** a client reads its game with `type=human`
- **THEN** its entry carries the user id as the name
- **AND** its entry carries `human` at position `4`

#### Scenario: A bad filter answers 400

- **GIVEN** a running server
- **WHEN** a client reads a game without `type`, with two `type` values, or with `type=bot`
- **THEN** each response status is `400`
- **AND** each message is `High score type must be one of: ai, both, human.`

#### Scenario: An unknown or unfinished session answers 404

- **GIVEN** a server with no session `X`, one active session `A`, and one row whose log is absent `Y`
- **WHEN** a client reads the game of `X`, `A`, or `Y`
- **THEN** each response status is `404`
- **AND** each message names the requested session id

#### Scenario: The game read changes nothing

- **GIVEN** stored users, games, sessions, and high-score rows
- **WHEN** a client sends the three valid game reads
- **THEN** no stored row changes
- **AND** no repository read runs during the request

## MODIFIED Requirements

### Requirement: Every completion path submits a score

`PentixGameLifecycle` SHALL submit the score after it stores the final session
log and after a next-piece request ends a session. The HTTP session import SHALL
store its replay through that lifecycle, so an imported game submits the same
way. `DemoRunService` SHALL submit the score after it stores each finished
engine session. The session log write SHALL happen before the score submission.
A repository failure in the lifecycle SHALL fail the request with `500`. A
repository failure in a demo run SHALL report the run as `failed` with the
storage message.

#### Scenario: An imported game fills the table

- **GIVEN** a signed-in human user and a browser session that reached game-over
- **WHEN** the client sends `POST /v1/session-imports` with that session
- **THEN** the response status is `201`
- **AND** the session's score appears in the human table
- **AND** the session log write happened before the score row

#### Scenario: A demo run fills the AI table

- **GIVEN** a completed demo run over two engines
- **WHEN** the run finishes
- **THEN** the AI table holds one row per finished engine session
- **AND** each row names that engine's AI user

#### Scenario: A storage failure fails the request

- **GIVEN** a high-score repository whose `submit` rejects
- **WHEN** an import or a next-piece request ends a session
- **THEN** the response status is `500`
- **AND** the session log is still stored

#### Scenario: A storage failure fails the run

- **GIVEN** a high-score repository whose `submit` rejects
- **WHEN** a demo session reaches `game-over`
- **THEN** the run reports `failed`
- **AND** the snapshot carries the storage error message

