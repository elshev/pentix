## MODIFIED Requirements

### Requirement: A rail session of a replay records its log and its import

While the current board set has a player origin, each demo board SHALL record one action entry for each operation it applies. A board set has a player origin when the player started it with `start`, `restart`, or `replay`, including the game-over phase that follows. An entry SHALL be `L`, `R`, `C`, `A`, `H`, or `T`, it SHALL follow the rule of the player log, and an operation that the board blocks SHALL add no entry. The log SHALL follow the board's own session, so a board that plays a new session starts a new log. During an attract demo the rail SHALL record nothing.

When a demo board's session reaches `game-over` in a player-origin board set, the client SHALL send one `POST <origin>/v1/session-imports` with `engineId`, `openingLevel`, `seedColumn`, `pieceIds`, and one action string per played piece. When that board set replays a stored game, the body SHALL also carry `gameId`. When that board set is a fresh player game, the body SHALL omit `gameId`, so the server creates a game for that AI session. The client SHALL send at most one import for one demo-board session id. The request SHALL carry no `Authorization` header, because the server takes the player from `engineId`.

A failed import SHALL write one `warn` record `Demo session import failed` with the context keys `endpoint`, `boardId`, and `engineId`. A successful import SHALL write no record, and it SHALL refresh the score tables, whether the table is visible or hidden. A finished rail session of an attract demo SHALL send no import.

#### Scenario: The rail log follows the played codes

- **GIVEN** a player-origin board set whose `demo-slot-1` board moves, rotates, and drops one piece
- **WHEN** the client reads that board's log
- **THEN** its first entry carries those codes in that order
- **AND** the log carries the board's opening level

#### Scenario: A replay log follows the played codes

- **GIVEN** a replay cycle whose `demo-slot-1` board moves, rotates, and drops one piece
- **WHEN** the client reads that board's log
- **THEN** its first entry carries those codes in that order
- **AND** the log carries the replay level

#### Scenario: A finished rail session imports once

- **GIVEN** a player-origin board set whose `demo-slot-2` session reaches `game-over`
- **WHEN** the phase changes
- **THEN** the client sends one import with `engineId` of that slot's engine
- **AND** the body carries the board's `seedColumn` and its log
- **AND** the request carries no `Authorization` header

#### Scenario: A fresh player game omits the game id

- **GIVEN** a player-origin board set that did not start from a replay
- **WHEN** a demo board reaches `game-over`
- **THEN** the import body carries no `gameId`
- **AND** the body still carries `engineId` and `seedColumn`

#### Scenario: A replay body names its stored game

- **GIVEN** a replay cycle of game `G`
- **WHEN** a demo board reaches `game-over`
- **THEN** the import body carries `gameId` `G`

#### Scenario: One board sends one import

- **GIVEN** a rail session that already sent its import
- **WHEN** the board re-renders
- **THEN** the client sends no second request for that session id

#### Scenario: An attract cycle sends nothing

- **GIVEN** an attract cycle with no player origin
- **WHEN** a demo board reaches `game-over`
- **THEN** the client sends no import

#### Scenario: A failed rail import keeps the boards running

- **GIVEN** a server that answers `500` to the import
- **WHEN** a rail session reaches `game-over`
- **THEN** one record carries level `warn` and `Demo session import failed`
- **AND** every other board keeps its timer
