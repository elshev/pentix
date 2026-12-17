## MODIFIED Requirements

### Requirement: A board set pairs the main session with one demo board per registered engine

Alongside the main board's session, the browser gameplay client SHALL keep one demo board per engine in the normalized `game.demoEngines` selection. The boards follow the selection order and use the stable rail-slot ids `demo-slot-1`, `demo-slot-2`, and so on. The number of demo boards SHALL NOT exceed the rail's capacity of `12` boards. A selection beyond that capacity SHALL NOT add boards. The client SHALL resolve every demo board's engine from the registry. The selection SHALL NOT contain `pentix` or `random`. With the built-in default selection, `demo-slot-1` plays `delphi5` and the rail plays the four default ids in selection order. Every board SHALL own its own `PentixGameSession`. All sessions created for one board set SHALL come from one and the same `PentixGame`. The client SHALL identify a demo board by its slot id, never by its engine id. The client SHALL address auto-play and engine operations to one board at a time. A demo board therefore keeps its slot id when the engine assigned to it changes. The main board's attract-demo engine SHALL be part of the board set. It SHALL start as `pentix` on the initial board set. Every later board set the client creates SHALL keep the engine the game state already holds. The demo engine a double-click brought to the main board therefore survives the player's next game, a restart, and the demo that follows. The rail SHALL always be reassigned in selection order. The rail SHALL NOT be derived from the main board's engine. The main board and a rail slot can therefore end up playing the same engine.

#### Scenario: The page load starts the main session and every selected demo board

- **GIVEN** a freshly loaded page with no player game in progress and the default selection
- **WHEN** the client initializes
- **THEN** the main board enters the attract demo with its own session
- **AND** one demo board exists per selected engine with a distinct session each
- **AND** every demo-board session has `status` `active`

#### Scenario: The engine assignment follows the selected list

- **GIVEN** a freshly created board set and the default selection
- **WHEN** the client resolves the engine of each demo board
- **THEN** `demo-slot-1` uses the registry engine with id `delphi5` and name `Delphi 5`
- **AND** no demo board uses `pentix`
- **AND** no demo board uses `random`
- **AND** the main board uses the registry engine with id `pentix`

#### Scenario: A later board set keeps the main board's engine

- **GIVEN** a main board running the `pentix` engine
- **WHEN** the player starts a game and later returns to the attract demo
- **THEN** the main board's attract demo is planned by `pentix`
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

### Requirement: A demo board auto-plays through its own engine and the shared session engine

Each demo board SHALL plan once per spawned piece with the engine assigned to it. That engine returns a `DemoActionLog` for the board's active piece. The board SHALL replay the log one action per gravity interval. It SHALL apply exactly one gravity tick at each interval boundary. It SHALL apply exactly one action through the shared `GameSessionEngine` halfway between two consecutive ticks. From the piece's spawn, the cadence is therefore half an interval, Action, the rest of the interval, Tick. Each demo board's session SHALL start with the demo's seeded mino. That mino is one settled cell on the row before last, in a column chosen when that board's session starts. The board SHALL keep that cell until its row is cleared. When the applied code is `H`, the board SHALL treat the code after it as the next action step. That step comes half an interval after the drop, and that code is the piece's last-tick action (`L`, `R`, `C`, or `A`). The board SHALL restart its interval rhythm. The tick that locks the dropped piece and spawns the next one then comes a full interval after the drop. When that drop settles the board's piece instead, the following code SHALL be dropped with the finished piece's log. That code SHALL NOT steer the spawned piece. Once the log is exhausted, the board SHALL apply ticks only until its piece locks. An action the board blocks SHALL leave the placement unchanged while that interval's tick still applies. Any unplayed actions SHALL be dropped when the piece locks. Every movement, rotation, hard drop, side-step, lock, and game-over detection SHALL go through the shared `GameSessionEngine`. The demo boards SHALL NOT re-implement those operations, and a demo board SHALL plan only with its own engine. The interval SHALL follow that board's own `session.statistics.level`. The board's tick and action SHALL run on one timer at half of that interval. A demo-board action therefore never lands in the same instant as its gravity tick.

#### Scenario: Each demo board plans with its own engine

- **GIVEN** a demo board and the engine assigned to it
- **WHEN** a piece spawns on that board
- **THEN** the board calls that engine's `plan` with the board, the piece's orientations, and its rotation point, and receives the piece's action log
- **AND** it does not consult another engine's planner for that piece

#### Scenario: A demo board starts with its seeded mino

- **GIVEN** a freshly created demo board
- **WHEN** its session starts
- **THEN** its board holds exactly one settled cell, on the row before last
- **AND** that cell stays until its row is cleared
- **AND** the board reports no locked pieces for it

#### Scenario: A demo board replays its log between ticks

- **GIVEN** a demo board whose engine returned the log `"LH"` for its current piece
- **WHEN** its next two gravity intervals elapse
- **THEN** the board moves the piece left at the midpoint of the first interval after it spawned
- **AND** the gravity tick that closes that interval comes half an interval later
- **AND** the board hard-drops the piece at the midpoint of the interval that tick opened
- **AND** the dropped piece stays in place until the next tick locks it

#### Scenario: A demo board takes its last-tick move after the drop

- **GIVEN** a demo board whose log reaches `H` followed by one `R`, and a piece that can still be placed one row lower
- **WHEN** the drop's step and the step after it are applied
- **THEN** the drop's step only hard-drops the piece, which stays where it landed
- **AND** the next step moves it one column right, half an interval later
- **AND** the tick a full interval after the drop locks it, and only the addressed board advances

#### Scenario: A settling drop drops the last-tick move

- **GIVEN** a demo board whose piece cannot move down and whose log's next codes are `H` and `R`
- **WHEN** that steering step is applied
- **THEN** the hard drop settles the piece through the shared engine
- **AND** the following `R` is dropped with the finished piece's log, so it never moves the spawned piece
- **AND** the next gravity step still applies to the spawned piece

#### Scenario: The random board lets gravity finish the piece

- **GIVEN** the `random` demo board whose log has been fully replayed and whose piece has not locked
- **WHEN** further intervals elapse
- **THEN** each interval applies one gravity tick and no action
- **AND** the piece locks through the shared engine

#### Scenario: The Delphi 5 board steers with its log

- **GIVEN** the `delphi5` demo board and a placed active piece
- **WHEN** the board replays the engine's log
- **THEN** the log rotates and moves the piece toward the engine's chosen destination
- **AND** it contains a hard drop, followed by the engine's last-tick move when the destination needs one
- **AND** every step goes through the shared `GameSessionEngine`

#### Scenario: A blocked action still ticks

- **GIVEN** a demo board whose next action the board blocks
- **WHEN** its interval elapses
- **THEN** the placement stays unchanged for the action
- **AND** that interval's gravity tick still applies

#### Scenario: A new piece drops the old log

- **GIVEN** a demo board whose piece locked with unplayed actions still in its log
- **WHEN** the next piece spawns
- **THEN** the board plans a fresh log for the new piece
- **AND** the previous piece's unplayed actions are never applied to it
