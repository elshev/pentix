## ADDED Requirements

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

`level` SHALL be the opening level of the stored log, and it SHALL be absent when
the log carries none. Its values SHALL be `0` to `9`, the range of the level
selector, so the client can open every level that the read answers. A stored level
outside that range SHALL be clamped into it, because the import body accepts `1` to
`10` and the selector cannot show a level above `9`.

`apps/pentix-server/src/replay-targets.ts` SHALL build the body through
`buildReplayTarget(lifecycle, sessionId)`. The builder SHALL read lifecycle memory
only. It SHALL read no repository, and it SHALL change no stored row. It SHALL
answer a session whatever its status, because a high-score row names only a finished
session.

An unknown session, a session without a stored log, and a session whose game is
absent SHALL answer `404 Not Found`. The message SHALL name the session id. A
session id that is not a UUIDv7 value SHALL answer `400 Bad Request`.

#### Scenario: One stored row answers its game

- **GIVEN** a stored row for session `S` on game `G` with a log that opened at level `9`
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

- **GIVEN** a stored demo session of a long game with `300` played pieces
- **WHEN** a client reads its replay target
- **THEN** the body holds no `actions` field and no `bestSessions` field
- **AND** its `game` holds only the compact game form

#### Scenario: A demo row answers its game

- **GIVEN** a stored demo session of game `G`
- **WHEN** a client reads its replay target
- **THEN** the body carries `game.id` `G`
- **AND** the body carries no user value

#### Scenario: A log without a level answers no level

- **GIVEN** a stored session whose log carries no opening level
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

A replacement SHALL store the new session log first, then submit its high-score row,
then delete the older session log and the older high-score row. That order SHALL
never delete a result before the store holds its replacement. The memory tables SHALL
follow: the older row SHALL leave `HighScoreService`, and the lifecycle SHALL forget
the older session.

After a replacement, the store SHALL hold exactly one finished session of `U` for
`G`, and one high-score row of `U` for the score of that session. A session log of
another game and another user SHALL NOT change.

`GameSessionRepository.delete(sessionId)` and `HighScoreRepository.delete(sessionId)`
SHALL delete the one row of that id, and each SHALL answer without an error when no
row holds that id.

#### Scenario: A higher replay replaces the stored session

- **GIVEN** a stored finished session of `U` on `G` with the score `900`
- **WHEN** the replay of `G` by `U` ends with the score `1200`
- **THEN** the store holds one finished session of `U` on `G`
- **AND** that session carries the score `1200`
- **AND** the older session log and its high-score row are gone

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
