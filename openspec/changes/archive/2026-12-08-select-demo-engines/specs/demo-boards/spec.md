## MODIFIED Requirements

### Requirement: A board set pairs the main session with one demo board per registered engine

Alongside the main board's session, the browser gameplay client SHALL keep one demo board per engine in the normalized `game.demoEngines` selection. The boards follow the selection order and use the stable rail-slot ids `demo-slot-1`, `demo-slot-2`, and so on. The number of demo boards SHALL NOT exceed the rail's capacity of `12` boards. A selection beyond that capacity SHALL NOT add boards. The client SHALL resolve every demo board's engine from the registry. The selection SHALL NOT contain `delphi5` or `random`. With the built-in default selection, `demo-slot-1` plays `claude-opus-5-5-extra` and the rail plays the twelve default ids in selection order. Every board SHALL own its own `PentixGameSession`. All sessions created for one board set SHALL come from one and the same `PentixGame`. The client SHALL identify a demo board by its slot id, never by its engine id. The client SHALL address auto-play and engine operations to one board at a time. A demo board therefore keeps its slot id when the engine assigned to it changes. The main board's attract-demo engine SHALL be part of the board set. It SHALL start as `delphi5` on the initial board set. Every later board set the client creates SHALL keep the engine the game state already holds. The demo engine a double-click brought to the main board therefore survives the player's next game, a restart, and the demo that follows. The rail SHALL always be reassigned in selection order. The rail SHALL NOT be derived from the main board's engine. The main board and a rail slot can therefore end up playing the same engine.

#### Scenario: The page load starts the main session and every selected demo board

- **GIVEN** a freshly loaded page with no player game in progress and the default selection
- **WHEN** the client initializes
- **THEN** the main board enters the attract demo with its own session
- **AND** one demo board exists per selected engine with a distinct session each
- **AND** every demo-board session has `status` `active`

#### Scenario: The engine assignment follows the selected list

- **GIVEN** a freshly created board set and the default selection
- **WHEN** the client resolves the engine of each demo board
- **THEN** `demo-slot-1` uses the registry engine with id `claude-opus-5-5-extra` and name `Claude Opus 5.5 Extra`
- **AND** no demo board uses `delphi5`
- **AND** no demo board uses `random`
- **AND** the main board uses the registry engine with id `delphi5`

#### Scenario: A later board set keeps the main board's engine

- **GIVEN** a main board running the `delphi5` engine after a double-click
- **WHEN** the player starts a game and later returns to the attract demo
- **THEN** the main board's attract demo is planned by `delphi5`
- **AND** the demo slots are assigned from the selected list again
- **AND** the main board may play the same engine as one of the rail slots

#### Scenario: Selecting another engine adds another rail board

- **GIVEN** a selection of two engines
- **WHEN** the player applies a selection of three engines
- **THEN** the rail contains `demo-slot-1`, `demo-slot-2`, and `demo-slot-3`
- **AND** `demo-slot-3` plays the third selected engine
- **AND** no browser-client code names that engine

#### Scenario: The rail capacity bounds the board count

- **GIVEN** a stored selection that names more than the rail's capacity of `12` engines
- **WHEN** the client normalizes the selection
- **THEN** the rail contains exactly `12` boards
- **AND** they play the first `12` stored engines in stored order

#### Scenario: An empty selection has no rail board

- **GIVEN** a stored selection of `[]`
- **WHEN** a board set is created
- **THEN** the rail holds no demo board
- **AND** the main board still runs its attract demo

#### Scenario: A board id names its rail slot, not its engine

- **GIVEN** a board set whose demo boards run `gemini-4-argon-high` and `kimi-k3-1-pro-max`
- **WHEN** the client enumerates the demo boards
- **THEN** their ids are `demo-slot-1` and `demo-slot-2`
- **AND** each id stays the same whatever engine that slot currently plays

#### Scenario: Every board has its own session

- **GIVEN** a board set
- **WHEN** the client compares the main session with the demo-board sessions
- **THEN** every session has a different session id
- **AND** each demo board has its own board snapshot and its own statistics

### Requirement: A new main session starts the demo boards in parallel

The client SHALL create a fresh session for the main board and a fresh session for each selected demo board in one state change. The triggers are the initial page load, `start`, `restart`, a level selection that starts a game from the game-over screen, and a replay start. Choosing the attract demo from the game-over screen also triggers it. All these sessions come from the new board set's game. Each new demo-board session SHALL open at the starting level applied to the main session. A replay start SHALL apply the replay level to every board. Each slot SHALL use the engine at its position in the normalized `game.demoEngines` selection. The main board SHALL keep the engine the game state holds, which starts as `delphi5`. Player actions on the main board (`tick`, `move`, `rotate`, `drop`, `pause`, `resume`) SHALL NOT create or reset demo-board sessions.

Each new demo-board session SHALL also keep the column of its seed mino and an action log of its own. The state SHALL hold that column, so a replay import can reproduce the seeded board. The log SHALL start empty with each session.

#### Scenario: Starting a player game starts every selected demo board

- **GIVEN** the attract demo with a board set
- **WHEN** the player starts a game
- **THEN** the main session is new and in the playing phase
- **AND** every selected demo-board session is new and `active`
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

#### Scenario: A fresh board set re-applies the selected engine list

- **GIVEN** a board set whose slots were exchanged by a double-click
- **WHEN** a new board set starts
- **THEN** each slot returns to the engine at its position in the selected list
- **AND** the main board keeps the engine the game state holds
