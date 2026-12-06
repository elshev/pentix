# session-replay Specification

## Purpose
Define how the system records a `PentixGameSession` as a compact action log. Each played piece's numeric ID plus its ordered actions form that log. The system reconstructs the session by replaying those actions through the deterministic engine, without storing every intermediate board state.
## Requirements
### Requirement: A session action alphabet defines recorded play

The system SHALL define a session action alphabet. `T` stands for a gravity tick, `L` for left, and `R` for right. `C` stands for clockwise rotation, `A` for anticlockwise rotation, and `H` for hard drop. Soft drop SHALL NOT be represented.

#### Scenario: The alphabet covers every recorded operation

- **GIVEN** a session being recorded
- **WHEN** a piece settles or an action is applied
- **THEN** every recorded entry is one of `T`, `L`, `R`, `C`, `A`, or `H`
- **AND** no soft-drop action appears in the log

### Requirement: A session is recorded as piece ID plus ordered actions

A session's recorded representation SHALL consist of the active piece's numeric ID and the ordered sequence of actions applied to it. The system SHALL NOT require storing the full board state after every action. The record SHALL carry an optional `level`, which is the session's opening level, and an optional `seedColumn`, which is the column of a demo seed mino. A live human session log SHALL omit both fields. An imported human session log SHALL carry `level` and SHALL omit `seedColumn`, because its replay needs the level of the local game. A demo session log SHALL carry both fields.

#### Scenario: The log is minimal

- **GIVEN** a session that has been played
- **WHEN** its recorded representation is inspected
- **THEN** it contains the piece ID and the ordered actions, not a per-action board snapshot

#### Scenario: A demo log names its opening state

- **GIVEN** a demo session that started at level `9` with a seed mino in column `7`
- **WHEN** its log is inspected
- **THEN** the log reports `level` `9` and `seedColumn` `7`

#### Scenario: A live human log carries no demo fields

- **GIVEN** a human session that a player played through the session endpoints
- **WHEN** its log is inspected
- **THEN** the log reports neither `level` nor `seedColumn`

#### Scenario: An imported human log carries its level

- **GIVEN** an imported session that opened at level `6`
- **WHEN** its log is inspected
- **THEN** the log reports `level` `6`
- **AND** it reports no `seedColumn`

### Requirement: Replay reconstructs the session state

Given a game's piece sequence and a session's action log, the system SHALL reproduce the session state. The system SHALL apply the recorded actions in order through the deterministic engine. When the log carries `level`, replay SHALL open the session at that level. When the log carries `seedColumn`, replay SHALL place the demo seed mino before it applies the recorded actions. When a field is absent, replay SHALL keep the default opening state.

#### Scenario: Replay matches live play

- **GIVEN** a game piece sequence and a recorded action log
- **WHEN** the actions are replayed in order
- **THEN** the reconstructed session state equals the state reached by live play

#### Scenario: A demo log replays its opening state

- **GIVEN** a demo log with `level` `9` and `seedColumn` `7`
- **WHEN** the log is replayed against its game
- **THEN** the reconstructed session opened at level `9`
- **AND** its opening board held the seed mino in column `7` of the row before last
- **AND** the final state equals the state that live demo playback reached

#### Scenario: A log without demo fields replays as before

- **GIVEN** a human session log without `level` and without `seedColumn`
- **WHEN** the log is replayed
- **THEN** the session opens at level `1` with no seed mino
- **AND** the recorded actions produce their earlier state

### Requirement: A compact demo action list expands to the recorded log

`pentix-core` SHALL export one helper that expands a compact demo action list
into a `SessionActionLog`. The helper SHALL open the session at `level` and seed
it from `seedColumn`. For each action string, it SHALL apply each code in order.
It SHALL apply one tick after each code and append `T`. Two exceptions apply. A
code that settles the piece takes no tick, because the next operation plans the
new piece. A hard drop with another code left takes no tick, because demo
playback applies the post-drop side-step before the tick. After an action string
ends, it SHALL apply ticks and append `T` until the active piece changes or the
session ends. An empty action string SHALL tick until the piece settles. The
expanded log SHALL equal the log that live demo playback recorded.

The helper SHALL reject a code outside `L`, `R`, `C`, `A`, and `H`. It SHALL
take the piece ids from the active piece and SHALL NOT read a piece id from the
compact list.

#### Scenario: Each action gains its tick

- **GIVEN** a compact demo action string `LC`
- **WHEN** the helper expands it
- **THEN** the returned piece actions start with `LTCT`
- **AND** the first tick follows `L` and the next tick follows `C`

#### Scenario: A hard drop keeps the side-step before the tick

- **GIVEN** a compact demo action string `HL`
- **WHEN** the helper expands it
- **THEN** the returned piece actions hold `HLT`

#### Scenario: A settled piece gains its trailing ticks

- **GIVEN** a compact action string that leaves the piece above the floor
- **WHEN** the helper expands it
- **THEN** it appends `T` until the piece locks and the next piece appears
- **AND** the replayed session advances to the next piece

#### Scenario: An empty string ticks until the piece settles

- **GIVEN** a compact demo action entry that is empty
- **WHEN** the helper expands it
- **THEN** the returned piece actions hold only `T` codes
- **AND** the count ends when the active piece changes

#### Scenario: The expanded log matches live playback

- **GIVEN** a demo engine that plans `ALLLLLHL` for one piece
- **WHEN** live playback records the log and the helper expands the compact plan
- **THEN** both `SessionActionLog` values hold the same piece ids and actions
- **AND** replay of either log reaches the same session state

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

