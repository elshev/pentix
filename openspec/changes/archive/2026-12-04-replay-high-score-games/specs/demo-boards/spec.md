## MODIFIED Requirements

### Requirement: A new main session starts the demo boards in parallel

The client SHALL create a fresh session for the main board and a fresh session for each demo board in one state change. The triggers are the initial page load, `start`, `restart`, a level selection that starts a game from the game-over screen, and a replay start. Choosing the attract demo from the game-over screen also triggers it. All these sessions come from the new board set's game. Each new demo-board session SHALL open at the starting level applied to the main session. A replay start SHALL apply the replay level to every board. Each slot SHALL return to the engine the registry assigns to its position (with the built-in engines `delphi5` in slot 1 and `random` in slot 2). The main board SHALL return to `random` as well. Player actions on the main board (`tick`, `move`, `rotate`, `drop`, `pause`, `resume`) SHALL NOT create or reset demo-board sessions.

Each new demo-board session SHALL also keep the column of its seed mino and an action log of its own. The state SHALL hold that column, so a replay import can reproduce the seeded board. The log SHALL start empty with each session.

#### Scenario: Starting a player game starts every demo board

- **GIVEN** the attract demo with a board set
- **WHEN** the player starts a game
- **THEN** the main session is new and in the playing phase
- **AND** every demo-board session is new and `active`
- **AND** all sessions belong to the new board set's game

#### Scenario: Restarting replaces the demo-board sessions

- **GIVEN** a running board set whose demo boards have locked pieces and scored
- **WHEN** the player restarts the game
- **THEN** each demo board receives a session with a new session id
- **AND** its board snapshot is empty and its statistics are zeroed
- **AND** its previous session is no longer rendered

#### Scenario: The demo boards open at the applied starting level

- **GIVEN** a configured starting level of `4`
- **WHEN** the player starts a game
- **THEN** the main session reports level `4`
- **AND** every demo-board session reports level `4`

#### Scenario: A level pick on the game-over screen starts a fresh board set

- **GIVEN** a game-over screen whose cooldown has elapsed and a configured level of `2`
- **WHEN** the player activates the `6` level button
- **THEN** a fresh player game starts at level `6`
- **AND** every demo board receives a fresh session at level `6`

#### Scenario: Player actions leave the demo boards alone

- **GIVEN** a running board set
- **WHEN** the player moves, rotates, hard-drops, pauses, or resumes
- **THEN** each demo-board session keeps the same session id, board snapshot, and statistics

#### Scenario: A fresh board set re-applies the registry assignment

- **GIVEN** a board set whose slots were exchanged by a double-click, so slot 1 plays `random` and slot 2 plays `delphi5`

## ADDED Requirements

### Requirement: A rail session of a replay records its log and its import

While the state carries a `replay` value, each demo board SHALL record one action
entry for each operation it applies. An entry SHALL be `L`, `R`, `C`, `A`, `H`, or
`T`, it SHALL follow the rule of the player log, and an operation that the board
blocks SHALL add no entry. The log SHALL follow the board's own session, so a board
that plays a new session starts a new log. Outside a replay the rail SHALL record
nothing.

When a demo board's session reaches `game-over` during a replay, the client SHALL
send one `POST <origin>/v1/session-imports` with `gameId`, `engineId`,
`openingLevel`, `seedColumn`, `pieceIds`, and one action string per played piece.
The client SHALL send at most one import for one demo-board session id. The request
SHALL carry no `Authorization` header, because the server takes the player from
`engineId`.

A failed import SHALL write one `warn` record `Demo session import failed` with the
context keys `endpoint`, `boardId`, and `engineId`. A successful import SHALL write
no record, and it SHALL refresh the visible score tables. A finished rail session
outside a replay SHALL send no import.

#### Scenario: The rail log follows the played codes

- **GIVEN** a replay cycle whose `demo-slot-1` board moves, rotates, and drops one piece
- **WHEN** the client reads that board's log
- **THEN** its first entry carries those codes in that order
- **AND** the log carries the replay level

#### Scenario: A finished rail session imports once

- **GIVEN** a replay cycle whose `demo-slot-2` session reaches `game-over`
- **WHEN** the phase changes
- **THEN** the client sends one import with `engineId` of that slot's engine
- **AND** the body carries the board's `seedColumn` and its log
- **AND** the request carries no `Authorization` header

#### Scenario: One board sends one import

- **GIVEN** a rail session that already sent its import
- **WHEN** the board re-renders
- **THEN** the client sends no second request for that session id

#### Scenario: A rail session outside a replay sends nothing

- **GIVEN** an attract cycle with no replay value
- **WHEN** a demo board reaches `game-over`
- **THEN** the client sends no import

#### Scenario: A failed rail import keeps the boards running

- **GIVEN** a server that answers `500` to the import
- **WHEN** a rail session reaches `game-over`
- **THEN** one record carries level `warn` and `Demo session import failed`
- **AND** every other board keeps its timer

- **WHEN** the player starts or restarts a game
- **THEN** slot 1 plays `delphi5` with a fresh session and slot 2 plays `random` with a fresh session
- **AND** the main board's attract demo is planned by `random`

#### Scenario: A replay start resets the rail on the stored game

- **GIVEN** a running board set and a replay target of game `G` at level `3`
- **WHEN** the client applies the `replay` action
- **THEN** every demo-board session is new and `active`
- **AND** each session reports level `3`
- **AND** each session draws from the sequence of `G`
- **AND** each slot keeps the engine of its position

#### Scenario: A new session keeps its seed column

- **GIVEN** a board set whose demo boards hold seeded sessions
- **WHEN** the client reads the state of one demo board
- **THEN** that board holds the column of its seed mino
- **AND** its log holds no entry yet
