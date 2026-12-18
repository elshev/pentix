# demo-mode Specification

## Purpose
Define the attract/demo mode. Its auto-play starts when no player game is active. It imitates player actions through the shared engine. It restarts itself after the same post-game-over delay a player game uses. It yields to player play, and it re-enters from player play.
## Requirements
### Requirement: Demo mode runs when no game is active

The browser gameplay client SHALL start demo mode when the page first loads with no player game in progress. A demo session SHALL be a purely local, non-persisted session that does not record any session-replay actions.

#### Scenario: Page load starts the demo

- **GIVEN** a freshly loaded page with no player game in progress
- **WHEN** the client initializes
- **THEN** the client enters the demo phase
- **AND** auto-plays a local session without any player input

### Requirement: The demo imitates player actions within the shared engine

The demo SHALL plan the active piece's actions with the demo engine selected from the shared demo engine registry. That engine SHALL return one `DemoActionLog` per spawned piece. The browser client SHALL replay the log one action per gravity interval. The client SHALL apply exactly one gravity tick every interval. It SHALL apply the next action code through the shared `GameSessionEngine` halfway between two consecutive ticks. From the piece's spawn, the cadence is therefore half an interval, Action, the rest of the interval, Tick. A piece that spawns when a tick locks the previous piece SHALL NOT be steered in the instant it spawns. Its first action SHALL land half an interval after that locking tick. The applied code can be `H`. The client SHALL then treat the code after it as the next action step. That code is the piece's last-tick action (`L`, `R`, `C`, or `A`). The client SHALL apply that step half an interval after the drop. It SHALL restart the interval rhythm. The tick that locks the dropped piece and spawns the next one then comes a full interval after the drop. The last-tick action SHALL therefore never share the drop's instant. The dropped piece SHALL stay resting for a full interval before the next piece appears. When the drop settles the piece instead, the following code SHALL be dropped with the old piece's log and SHALL NOT steer the new piece. Once the log is exhausted the client SHALL apply ticks only until the piece locks. An action the board blocks SHALL leave the placement unchanged, and the interval's tick SHALL still apply. The browser client SHALL keep the main board's selected engine in its game state as a demo engine id. The client SHALL resolve that engine from the registry by id. It SHALL initialize the engine to `pentix` on the initial page load. It SHALL keep that engine when a player session starts and when a demo session restarts. It SHALL NOT keep a separate temporary or hard-coded engine override constant outside that state. The selected engine SHALL travel with the session it planned. When the main board and a demo board exchange sessions, each board SHALL plan with the engine that arrived with its session. The log SHALL be planned once per spawned piece and replayed across intervals. The demo SHALL NOT re-plan mid-piece. It SHALL NOT ask the engine on the last tick. It SHALL drop any unplayed actions when the piece locks. All demo movement, rotation, hard drop, side-step, locking, and game-over detection SHALL go through the shared `GameSessionEngine`. The demo SHALL NOT re-implement those operations. It SHALL NOT apply an action and a gravity tick in the same instant. It SHALL NOT let a second timer advance its gravity.

#### Scenario: The demo plans with the selected engine

- **GIVEN** an active demo session and a demo engine selected from the registry
- **WHEN** a piece spawns
- **THEN** the demo calls that engine's `plan` with the board, the piece's orientations, and its rotation point, and receives its action log
- **AND** it does not consult another engine's planner for that piece

#### Scenario: The demo replays the log between ticks

- **GIVEN** an active demo session whose engine returned the log `"LR"` for the current piece
- **WHEN** the first two gravity intervals elapse
- **THEN** the piece moves left at the midpoint of the first interval after it spawned
- **AND** the gravity tick that closes that interval comes half an interval later
- **AND** the piece moves right at the midpoint of the interval that tick opened
- **AND** the piece moves once and descends once per interval, at different instants

#### Scenario: The first action lands halfway through the first interval

- **GIVEN** a piece that has just spawned and a log that starts with `L`
- **WHEN** the first gravity interval elapses
- **THEN** the piece moves left after half of that interval has passed
- **AND** it does not descend before that action
- **AND** its first descent comes a full interval after it spawned

#### Scenario: The spawned piece waits before it is steered

- **GIVEN** a demo session whose steering step hard-drops the piece onto the floor
- **WHEN** that step is applied
- **THEN** the dropped piece stays where it landed, unlocked, for a full interval
- **AND** the step after the drop is another action — the log's last-tick action, when it carries one — not the locking tick
- **AND** the tick that locks it and spawns the next piece comes a full interval after the drop
- **AND** the spawned piece's first action comes half an interval after that tick

#### Scenario: The demo applies the last-tick action after the hard drop

- **GIVEN** an active demo session whose log reaches `H` and carries one `R` after it, with the piece on the floor beside a pocket on its right
- **WHEN** the drop's step and the step after it are applied
- **THEN** the drop's step only hard-drops the piece, which stays where it landed
- **AND** the next step moves it one column right, half an interval later
- **AND** the tick a full interval after the drop locks it in the pocket column rather than the column it was dropped in

#### Scenario: A drop that settles drops the last-tick action with the old log

- **GIVEN** a log whose next codes are `H` and `R` and a piece that cannot move down at the moment of the drop
- **WHEN** that steering step is applied
- **THEN** the hard drop settles the piece
- **AND** the following `R` belongs to the finished piece's log, so the spawned piece is never moved by it
- **AND** the next gravity step still applies to the spawned piece

#### Scenario: Gravity continues after the log ends

- **GIVEN** a piece whose log has been fully replayed and which has not locked
- **WHEN** further gravity intervals elapse
- **THEN** each interval applies one gravity tick and no action
- **AND** the piece locks when a tick settles it

#### Scenario: A blocked action does not stall the demo

- **GIVEN** a resting piece and a log whose next action the board blocks
- **WHEN** that steering step and the following tick are applied
- **THEN** the blocked action leaves the placement unchanged
- **AND** the interval's tick locks the piece and the next piece spawns
- **AND** the unplayed actions of the old piece are dropped

#### Scenario: The main board starts on the Pentix engine

- **GIVEN** a freshly loaded page whose attract demo still runs the engine it started with
- **WHEN** the client selects the engine that plans the main board's actions
- **THEN** it resolves the registry engine whose id is `pentix` and whose display name is `Pentix`
- **AND** it reads that id from the game state instead of a hard-coded selection outside it

#### Scenario: The log follows the classic placement preference

- **GIVEN** an active demo session with a placeable active piece and the `delphi5` engine selected
- **WHEN** the engine returns the piece's log
- **THEN** the log steers toward a placement that is lower, reduces the number of column holes, and completes more full rows
- **AND** among placements with equal score it steers toward the one the classic tie-breaks prefer
- **AND** when, and only when, the preferred placement cannot be reached by a straight drop, the log carries that one side-step after its `H`

#### Scenario: The log is held for the whole piece

- **GIVEN** an active demo session and a planned action log
- **WHEN** the demo replays it over several ticks
- **THEN** the log is not replaced until the piece locks or a new piece spawns

#### Scenario: An engine that returns an empty log lets the piece fall

- **GIVEN** an active demo session whose selected engine returns an empty log
- **WHEN** the gravity intervals elapse
- **THEN** the demo applies no actions
- **AND** the piece falls and locks through the shared `GameSessionEngine`

#### Scenario: The selected engine follows a swapped session

- **GIVEN** a main board running its attract demo with the `pentix` engine and a demo board running the `delphi5` engine
- **WHEN** the player double-clicks that demo board and its session moves to the main board
- **THEN** the main board plans its pieces with the `delphi5` engine
- **AND** the demo board that received the previous main session plans with the `pentix` engine

#### Scenario: A player game keeps the swapped engine

- **GIVEN** a main board running the `delphi5` engine after a swap
- **WHEN** the player starts or restarts a game and that game later gives way to the attract demo
- **THEN** the main board's attract demo is still planned by the `delphi5` engine
- **AND** the rail slots are assigned in registry order again

#### Scenario: The attract demo keeps its engine across an automatic restart

- **GIVEN** a main board running the `delphi5` engine after a swap, whose demo session and demo boards have all reached game over
- **WHEN** the `700` ms delay measured from the last board's end elapses and a fresh demo cycle starts
- **THEN** the fresh main demo session is planned by the `delphi5` engine
- **AND** the rail slots are assigned in registry order again

### Requirement: Starting a player game exits the demo

From the demo phase, a start input SHALL create a fresh `PentixGame` and `PentixGameSession` at the configured starting level and transition the client into the playing phase.

#### Scenario: The player starts during the demo

- **GIVEN** the client is in the demo phase
- **WHEN** the player triggers a start input (Enter or Space)
- **THEN** the client creates a fresh player session at the configured starting level
- **AND** enters the playing phase

### Requirement: Space re-enters the demo after a player game over

After a player game over, the final board SHALL remain visible. Pressing Space SHALL then start the demo, which clears the board and auto-plays, without immediately starting a player game.

#### Scenario: Space starts the demo after game over

- **GIVEN** a player session in the game-over phase with its final board visible
- **WHEN** the player presses Space
- **THEN** the client starts a fresh demo session
- **AND** auto-plays while the player's final board is replaced by the demo board

### Requirement: The demo advances one action and one gravity step per interval

The browser gameplay client SHALL advance the demo on one timer per board. That timer SHALL run at half of that board's gravity interval. The client SHALL alternate between two board-addressed steps. A gravity step SHALL apply exactly one `GameSessionEngine.tick`. A steering step SHALL apply exactly one action from the selected engine's log when the log still has an unplayed action. The steering step SHALL NOT apply a gravity tick. The client SHALL NOT advance demo gravity from any other timer or from the steering step. After a hard drop the client SHALL schedule the next step as a steering step again. The log's last-tick action then lands half an interval after the drop. The gravity step that locks the dropped piece comes a full interval after the drop, rather than at the next tick boundary. Once the log has no unplayed actions the steering step SHALL apply no action and the gravity step SHALL keep running once per interval. Each step SHALL name the board it belongs to. The steering step SHALL also name the session id and piece index it was planned for. The client SHALL ignore a steering step that no longer matches the addressed board, the current demo session, or the current piece. It SHALL also ignore a gravity step addressed to a board that no longer exists or whose session is not `active`.

#### Scenario: The action and the tick never land together

- **GIVEN** an active demo session and a log with an unplayed action
- **WHEN** a gravity step is applied and half an interval later that steering step is applied
- **THEN** the gravity step moves the piece down one row, or locks it when it cannot
- **AND** the steering step applies that one action at the interval's midpoint
- **AND** no other timer advances the demo

#### Scenario: The steering step applies no gravity step

- **GIVEN** an active demo session with an unplayed lateral action
- **WHEN** that steering step is applied
- **THEN** the piece moves one column and keeps its row
- **AND** no gravity tick is applied by that step

#### Scenario: The last-tick action is the step after the drop

- **GIVEN** an active demo session at a log position whose code is `H` and whose following code is `R`
- **WHEN** the steering step is applied
- **THEN** that step applies only the hard drop
- **AND** the next step is a steering step that applies `R`, half an interval later
- **AND** the gravity step after it locks the piece, a full interval after the drop

#### Scenario: An exhausted log runs ticks only

- **GIVEN** an active demo session whose log has no unplayed actions
- **WHEN** the steering step and the gravity step are applied
- **THEN** the steering step applies no action
- **AND** the gravity step still applies one gravity tick

#### Scenario: A stale demo step is ignored

- **GIVEN** a steering step planned for a board, session id, or piece index that no longer matches the current demo state
- **WHEN** the client applies that step
- **THEN** the demo state is left unchanged

#### Scenario: A gravity step for a finished board is ignored

- **GIVEN** a demo board whose session has reached `status` `game-over`
- **WHEN** a gravity step addressed to that board is applied
- **THEN** the whole board set is left unchanged
- **AND** the finished board keeps its final cells and statistics

### Requirement: Every demo session starts with a seeded mino

Each demo session the browser client creates SHALL start with exactly one settled mino on the row before last, at `height - 2`. The session SHALL choose the column of that mino at random when the session starts. The seeded mino SHALL be an ordinary settled cell. It SHALL carry a piece key like any locked piece, so it survives line-clear rebuilds. It SHALL NOT count as a locked piece in the session statistics. It SHALL add no score, cleared lines, or level progress. It SHALL stay part of the board until its row is completed and cleared. It is not dropped when the demo starts, and it is not removed after a fixed delay. The demo therefore plays on around it. The seeding SHALL apply to the main board's attract demo on the initial page load. It SHALL also apply when a player game gives way to the demo and on every automatic demo restart. It SHALL apply to every rail demo board. It SHALL NOT apply to a player session.

#### Scenario: A demo starts with the seeded mino

- **GIVEN** a freshly loaded page
- **WHEN** the attract demo session starts
- **THEN** its board holds exactly one settled cell, on the row before last
- **AND** that cell sits in a column of the board
- **AND** the session reports no locked pieces and no score for it

#### Scenario: The seed stays while the demo plays around it

- **GIVEN** a demo session with its seeded mino
- **WHEN** the demo locks several pieces without completing the seeded row
- **THEN** the seeded cell is still settled where it was
- **AND** the demo keeps planning around that overhang

#### Scenario: Every demo start re-seeds the board

- **GIVEN** a player game that has ended, or a demo that reached game over
- **WHEN** the attract demo starts again, by the player pressing Space or by the automatic restart
- **THEN** the fresh demo session starts with one seeded mino on the row before last
- **AND** its column is chosen when that session starts

#### Scenario: A player session starts empty

- **GIVEN** a player who starts or restarts a game
- **WHEN** the client creates the player's session
- **THEN** the main board's session has no settled cells
- **AND** the rail demo boards created with it still get their seeded mino

- **THEN** the demo state is left unchanged

### Requirement: A demo pause holds the main board and every demo board

A pause of the attract demo SHALL change the phase from `demo` to `demo-paused`. In `demo-paused`, the main demo SHALL NOT advance and every demo board SHALL NOT advance. A rail `demoTick` or `demoAction` step that arrives in `demo-paused` SHALL leave the state unchanged. A stale main demo step SHALL also leave the state unchanged. A `swapBoard` action in `demo-paused` SHALL leave the state unchanged, and the rail SHALL offer no swap in that phase. The level selector and the level keys SHALL retune the main session and every rail session in `demo-paused` as they do in `demo`. The sessions SHALL stay paused. A resume SHALL return the phase to `demo`, and the main session and every active rail session SHALL continue from the frozen piece and level.

#### Scenario: Pausing the demo stops the main board

- **GIVEN** a state in the `demo` phase with an active main session
- **WHEN** the demo is paused
- **THEN** the phase is `demo-paused`
- **AND** the main demo timer is inactive

#### Scenario: Pausing the demo stops every rail board

- **GIVEN** a state in the `demo-paused` phase and an active demo board
- **WHEN** a `demoTick` or a `demoAction` step for that board arrives
- **THEN** the board session stays as it was

#### Scenario: A late main demo step does not change a paused demo

- **GIVEN** a state in the `demo-paused` phase
- **WHEN** a `demoTick` or a `demoAction` step for `main` arrives
- **THEN** the state stays as it was

#### Scenario: A swap is blocked while the demo is paused

- **GIVEN** a state in the `demo-paused` phase
- **WHEN** a `swapBoard` action arrives
- **THEN** the state stays as it was
- **AND** the rail does not offer the swap

#### Scenario: The level selector retunes a paused demo

- **GIVEN** a state in the `demo-paused` phase at level `9`
- **WHEN** the level selector chooses level `5`
- **THEN** the main session and every rail session hold level `5`
- **AND** the phase stays `demo-paused`

#### Scenario: A resume continues the same demo

- **GIVEN** a state in the `demo-paused` phase
- **WHEN** the demo is resumed
- **THEN** the phase is `demo`
- **AND** the main session keeps its piece and its level
- **AND** every active rail board keeps its piece and its level

