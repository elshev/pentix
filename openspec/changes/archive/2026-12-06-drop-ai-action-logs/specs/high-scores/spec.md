## MODIFIED Requirements

### Requirement: Every completion path submits a score

`PentixGameLifecycle` SHALL submit the score after it stores the final session
result. A human result is its action log; an AI result is its statistics-only
session row. The HTTP session import SHALL store its replay through that
lifecycle, so an imported game submits the same way. `DemoRunService` SHALL
submit the score after it stores each finished engine session result. The session
result write SHALL happen before the score submission. A repository failure in
the lifecycle SHALL fail the request with `500`. A repository failure in a demo
run SHALL report the run as `failed` with the storage message.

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
- **AND** each row follows one statistics-only session result write

#### Scenario: A storage failure fails the request

- **GIVEN** a high-score repository whose `submit` rejects
- **WHEN** an import or a next-piece request ends a session
- **THEN** the response status is `500`
- **AND** the session result is still stored

#### Scenario: A storage failure fails the run

- **GIVEN** a high-score repository whose `submit` rejects
- **WHEN** a demo session reaches `game-over`
- **THEN** the run reports `failed`
- **AND** the snapshot carries the storage error message

### Requirement: One high-score row expands to its statistics and its best sessions

`GET /v1/high-scores/{sessionId}` SHALL return `200 OK` with `sessionId`,
`name`, `score`, `achievedAt`, `type`, `gameId`, `statistics`, and
`bestSessions`. The body SHALL NOT carry a `game` field.

`statistics` SHALL carry `score`, `level`, `clearedLines`, `blocks`, and
`actions`. It SHALL NOT carry `pieceCounts`. A human session takes those values
from its replayed action log. A statistics-only AI session takes them from its
stored result.

`bestSessions` SHALL hold only sessions with status `game-over` whose `gameId`
matches the row's session. It SHALL include a human session with a stored log
and an AI session with a stored statistics-only result. Each entry SHALL carry
`sessionId`, `userId`, `name`, `type`, `score`, `clearedLines`, `blocks`, and
`achievedAt`. An entry SHALL NOT carry `actions`, `engineId`, `level`, or
`seedColumn`. `name` SHALL be the retained user name, or the user id when the
user is no longer retained. `type` SHALL be the retained user type, or `human`
when the user is no longer retained.

The list SHALL order by `score` descending, then `achievedAt` ascending, then
`sessionId` ascending. `achievedAt` SHALL be the stored high-score row value
when that row exists, and the UUIDv7 timestamp of the session id otherwise. The
list SHALL hold at most `bestSessionCount` entries. The optional
`bestSessionCount` query parameter SHALL default to `9` and SHALL accept an
integer from `1` to `32`.

A missing high-score row and a row without a stored session result SHALL answer
`404 Not Found` with a message that names the session id. A session id that is
not a UUIDv7 value and a `bestSessionCount` outside `1` to `32` SHALL answer
`400 Bad Request` with a message that names the accepted value. A request SHALL
NOT create, update, or delete a high-score row, session result, game, or user.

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

- **GIVEN** a stored AI session result with level `9`, seed column `7`, and a
  retained user with engine id `corner-ai`
- **WHEN** a client reads its high-score detail
- **THEN** its entry carries `type` `ai`
- **AND** it carries no `actions`, no `engineId`, no `level`, and no
  `seedColumn`

#### Scenario: A statistics-only AI row expands

- **GIVEN** an AI high-score row whose session holds statistics and no action log
- **WHEN** a client sends `GET /v1/high-scores/{sessionId}`
- **THEN** the response status is `200`
- **AND** its `statistics` equals the stored statistics without `pieceCounts`
- **AND** its `bestSessions` includes that session

#### Scenario: A missing row or result answers 404

- **GIVEN** a server whose table holds no row for session `X`, and a row `Y`
  whose stored session result is absent
- **WHEN** a client reads the detail of `X` or `Y`
- **THEN** each response status is `404`
- **AND** the message names the requested session id

#### Scenario: A malformed request answers 400

- **GIVEN** a running server
- **WHEN** a client reads a detail with a non-UUIDv7 id, or with
  `bestSessionCount` of `0`, `33`, or `1.5`
- **THEN** the response status is `400`
- **AND** the message names the accepted value

### Requirement: The read ranks one game's high scores per user

`GET /v1/high-scores/{sessionId}/game` SHALL require a `type` query parameter with the value `ai`, `human`, or `both`. It SHALL answer `200 OK` with an object that carries `gameId`, `type`, and `scores`.

`scores` SHALL hold the compact entries that the list read defines. Each entry holds five positions: the session id, the name, the score, the base64 achievement date, and the user type. `scores` SHALL hold at most `GAME_HIGH_SCORE_ROW_COUNT` entries, and that constant SHALL be `20`.

The read SHALL resolve the stored session of `sessionId`, and that session SHALL have status `game-over` and a stored session result. It SHALL rank every finished session of the same game. The order SHALL be `score` descending, then `achievedAt` ascending, then `sessionId` ascending. It SHALL then keep the rows of the requested type. A `human` read SHALL keep human rows, an `ai` read SHALL keep AI rows, and a `both` read SHALL keep both. A session of a user that is no longer retained SHALL count as `human`. Its name SHALL be the user id, as the detail read does.

The read SHALL keep one row per `userId`. It SHALL keep the first row of each user in the ranked list. That row carries the user's best score, and a tie SHALL follow the rank rule. The `20`-row cap SHALL apply after the dedupe.

`achievedAt` SHALL be the stored high-score row value when that row exists, and the UUIDv7 timestamp of the session id otherwise. A session with neither value SHALL be skipped. A missing high-score row for `sessionId` SHALL NOT fail the read, because this ranking reads the sessions.

A missing `type`, a repeated `type`, or another value SHALL answer `400 Bad Request`. Its message SHALL be `High score type must be one of: ai, both, human.` A session id that is not a UUIDv7 value SHALL answer `400 Bad Request`. An unknown session, an unfinished session, a session without a stored session result, and a session whose game is absent SHALL answer `404 Not Found`. The message SHALL name the session id.

The read SHALL answer from lifecycle memory. It SHALL NOT read a repository, and it SHALL NOT change a stored high-score row, session result, game, or user. A statistics-only AI session SHALL rank from its stored statistics.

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

#### Scenario: A statistics-only AI row ranks

- **GIVEN** a game with one human log and one AI session result without a log
- **WHEN** a client reads the game with `type=both`
- **THEN** both entries appear in score order
- **AND** the AI entry comes from its stored statistics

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

- **GIVEN** a server with no session `X`, one active session `A`, and one row whose session result is absent `Y`
- **WHEN** a client reads the game of `X`, `A`, or `Y`
- **THEN** each response status is `404`
- **AND** each message names the requested session id

#### Scenario: The game read changes nothing

- **GIVEN** stored users, games, sessions, and high-score rows
- **WHEN** a client sends the three valid game reads
- **THEN** no stored row changes
- **AND** no repository read runs during the request

### Requirement: The read names the game to replay for one stored row

`GET /v1/high-scores/{sessionId}/replay` SHALL answer `200 OK` with one body that
carries `sessionId`, `game`, and the optional `level`. `game` SHALL hold the compact
game form that `POST /v1/games` answers.

`game.pieceIds` SHALL hold the whole piece sequence of that game as base64 with one
byte per id, and that value is the sequence of the replay. `game.cells` SHALL hold
the opening board as base64 with one byte per cell. `game.availablePieceIds` SHALL
hold the piece set of that game.

The body SHALL carry no action string, no best-session list, and no user value. It
SHALL carry no `board` field, because the compact `cells` field already holds the
board. A start read stays small, and the client already holds the row.

`level` SHALL be the opening level of the stored session result. For a human
session it SHALL be the opening level of the stored log; for an AI session it
SHALL be the opening level stored beside its statistics. It SHALL be absent when
the result carries no level. Its values SHALL be `0` to `9`, the range of the
level selector, so the client can open every level that the read answers. A
stored level outside that range SHALL be clamped into it, because the import body
accepts `1` to `10` and the selector cannot show a level above `9`.

`apps/pentix-server/src/replay-targets.ts` SHALL build the body through
`buildReplayTarget(lifecycle, sessionId)`. The builder SHALL read lifecycle memory
only. It SHALL read no repository, and it SHALL change no stored row. It SHALL
answer a session whatever its status, because a high-score row names only a finished
session.

An unknown session, a session without a stored session result, and a session whose
game is absent SHALL answer `404 Not Found`. The message SHALL name the session id.
A session id that is not a UUIDv7 value SHALL answer `400 Bad Request`.

#### Scenario: One stored row answers its game

- **GIVEN** a stored row for session `S` on game `G` with an opening level of `9`
- **WHEN** a client sends `GET /v1/high-scores/S/replay`
- **THEN** the response status is `200`
- **AND** the body carries `sessionId` `S` and `game.id` `G`
- **AND** its `game.pieceIds` decodes to the stored sequence of `G`
- **AND** its `level` is `9`

#### Scenario: The body carries the piece sequence

- **GIVEN** a stored game `G` whose sequence starts with the piece ids `3`, `5`, and `7`
- **WHEN** a client reads the replay target of a row of `G`
- **THEN** `game.pieceIds` decodes to that sequence
- **AND** `game.cells` decodes to the opening board of `G`
- **AND** the client rebuilds the whole `PentixGame` from those two values

#### Scenario: The body carries no action log

- **GIVEN** a stored AI session of a long game with `300` played pieces
- **WHEN** a client reads its replay target
- **THEN** the body holds no `actions` field and no `bestSessions` field
- **AND** its `game` holds only the compact game form

#### Scenario: An AI row answers its game without a log

- **GIVEN** a stored AI session result of game `G` with opening level `9`
- **WHEN** a client reads its replay target
- **THEN** the body carries `game.id` `G`
- **AND** the body carries `level` `9`
- **AND** the body carries no user value

#### Scenario: A result without a level answers no level

- **GIVEN** a stored session result that carries no opening level
- **WHEN** a client reads its replay target
- **THEN** the body carries no `level`
- **AND** the body still carries its `game`

### Requirement: A better replay replaces one user's stored session

`apps/pentix-server/src/replayed-sessions.ts` SHALL decide the stored result of one
finished replay of game `G` by user `U`. It SHALL find the best finished session of
`G` and `U` through `rankAllGameSessions`, and that session is the current result of
that user for that game.

When `U` holds no finished session of `G`, the replay SHALL be stored. When the
replay `score` is greater than the score of that session, the replay SHALL replace
it. A replay `score` that is equal or lower SHALL store nothing, and the store SHALL
keep every row it held.

A replacement SHALL store the new session result first, then submit its high-score
row, then delete the older session result and the older high-score row. A human
result is its action log; an AI result is its statistics-only row. That order SHALL
never delete a result before the store holds its replacement. The memory tables SHALL
follow: the older row SHALL leave `HighScoreService`, and the lifecycle SHALL forget
the older session.

After a replacement, the store SHALL hold exactly one finished session of `U` for
`G`, and one high-score row of `U` for the score of that session. A session result of
another game and another user SHALL NOT change. An AI replacement SHALL hold
statistics and SHALL hold no action log.

`GameSessionRepository.delete(sessionId)` and `HighScoreRepository.delete(sessionId)`
SHALL delete the one row of that id, and each SHALL answer without an error when no
row holds that id.

#### Scenario: A higher replay replaces the stored session

- **GIVEN** a stored finished session of `U` on `G` with the score `900`
- **WHEN** the replay of `G` by `U` ends with the score `1200`
- **THEN** the store holds one finished session of `U` on `G`
- **AND** that session carries the score `1200`
- **AND** the older session result and its high-score row are gone

#### Scenario: An AI replay stores statistics and no log

- **GIVEN** an AI user `U` with a stored result of `G` at score `900`
- **WHEN** an AI replay of `G` by `U` ends with the score `1200`
- **THEN** the store holds one statistics-only result of `U` on `G`
- **AND** it holds no action log for that session
- **AND** the older result and its high-score row are gone

#### Scenario: An equal replay stores nothing

- **GIVEN** a stored finished session of `U` on `G` with the score `900`
- **WHEN** the replay of `G` by `U` ends with the score `900`
- **THEN** the store keeps the stored session and its row
- **AND** it holds no second session of `U` on `G`

#### Scenario: A lower replay stores nothing

- **GIVEN** a stored finished session of `U` on `G` with the score `900`
- **WHEN** the replay of `G` by `U` ends with the score `300`
- **THEN** the store keeps the stored session and its row
- **AND** no high-score row enters a table

#### Scenario: The first replay stores

- **GIVEN** a user who holds no finished session of `G`
- **WHEN** the replay of `G` ends with the score `400`
- **THEN** the store holds that session and its row

#### Scenario: The replaced row leaves the table

- **GIVEN** a human row of session `S` with the score `900` that the table lists
- **WHEN** a replacement stores session `T` with the score `1200`
- **THEN** `GET /v1/high-scores?type=human` lists no row of `S`
- **AND** it lists the row of `T`

#### Scenario: Another user keeps their session

- **GIVEN** a finished session of `V` on `G`
- **WHEN** a replay of `G` by `U` replaces the session of `U`
- **THEN** the session of `V` and its row keep their values

#### Scenario: An unknown session answers 404

- **GIVEN** a server whose store holds no session `X`
- **WHEN** a client sends `GET /v1/high-scores/X/replay`
- **THEN** the response status is `404`
- **AND** the message names `X`

#### Scenario: A malformed id answers 400

- **GIVEN** a running server
- **WHEN** a client sends `GET /v1/high-scores/session-one/replay`
- **THEN** the response status is `400`

#### Scenario: The read changes nothing

- **GIVEN** stored users, games, sessions, and high-score rows
- **WHEN** a client sends the replay target read
- **THEN** no stored row changes
- **AND** no repository read runs during the request
