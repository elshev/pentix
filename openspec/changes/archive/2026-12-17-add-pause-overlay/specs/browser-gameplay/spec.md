## MODIFIED Requirements

### Requirement: The lifecycle spans demo, demo-over, playing, paused, and game-over

The UI SHALL present a demo state on first load. The UI SHALL transition to playing when the player starts, by creating a fresh `PentixGame` and `PentixGameSession`. The UI SHALL support pause and resume in `playing` and in `demo`. A player game pause SHALL enter `paused`. A demo pause SHALL enter `demo-paused`. It SHALL hold a finished attract demo in a `demo-over` state until the whole board set has finished and its restart delay has run. It SHALL enter a game-over state when `session.status` becomes `'game-over'`. On game-over the UI SHALL preserve the final locked board and draw no active, failed spawn piece. The UI SHALL offer both a fresh player game and re-entry to the demo.

#### Scenario: The client starts in demo mode on first load

- **GIVEN** no player game is in progress
- **WHEN** the page first loads
- **THEN** the UI enters the demo state
- **AND** auto-plays a local session

#### Scenario: Starting a game creates fresh state

- **GIVEN** the demo or game-over state
- **WHEN** the player starts
- **THEN** the UI creates a new `PentixGame` and `PentixGameSession`
- **AND** the UI enters the playing state

#### Scenario: Pausing and resuming

- **GIVEN** a playing session
- **WHEN** the player pauses
- **THEN** gravity stops and the UI enters the paused state
- **AND** resuming returns to playing with gravity running

#### Scenario: A demo pause enters demo-paused

- **GIVEN** an active attract demo
- **WHEN** the demo is paused
- **THEN** the UI enters the `demo-paused` state
- **AND** a resume returns the UI to the `demo` state with the same session

#### Scenario: A finished demo holds its final board

- **GIVEN** an active demo whose next step ends its game
- **WHEN** that result is applied
- **THEN** the client enters the `demo-over` state with the finished demo's session still rendered
- **AND** no game-over overlay is presented
- **AND** the state lasts until every demo board has ended and the restart delay has run, or the player asks for the next demo

#### Scenario: Game over preserves the final board and offers restart or demo

- **GIVEN** a session whose `tick` result has `status` `'game-over'`
- **WHEN** the UI renders that result
- **THEN** the UI enters the game-over state with the final locked board still visible and no failed spawn piece drawn
- **AND** the UI offers a fresh player game and re-entry to the demo

### Requirement: The HUD shows live statistics and an optional next piece

The UI SHALL present an untitled statistics panel above the board. This panel SHALL show the session's score, cleared lines, and locked-piece count on a single horizontal line. The panel labels the locked-piece count "Pieces" and reads it from `session.statistics.blocks`. The panel SHALL update after every state change. Above that statistics line the panel SHALL render one name line. This name line names the current occupant of the main board. The line reads `Player01` while a player game is in progress (`playing`, `paused`, or `game-over`). It reads the name of the demo engine currently assigned to the main board. This happens while the main board runs its attract demo (`demo`, `demo-paused`, or `demo-over`), including the post-game-over demo delay. The demo engine name is `Random` for `random` and `Delphi 5` for `delphi5`. The name line SHALL be read from the same game state as the phase and the session and SHALL NOT be editable. The panel SHALL NOT render a "MainStatistics" title or any other panel heading. The panel SHALL NOT render a level line, level value, or secondary statistics panel beneath it. The locked-piece counter SHALL be a drop-down toggle that opens the pieces statistics popup described below. When the next-piece preview setting is enabled, the statistics line SHALL show the next piece as the leftmost item. The preview SHALL render inside a fixed-size frame. The frame dimensions SHALL NOT change between pieces, and the preview SHALL never resize the panel. The preview minos SHALL scale with the board minos by the same 20%. The preview SHALL be disabled on first load (the default is off) and SHALL be toggleable by the player at any phase.

#### Scenario: The HUD reflects the session snapshot

- **GIVEN** a session with known statistics and a `nextPieceKey`
- **WHEN** the game renders for the first time
- **THEN** the statistics line above the board shows `score`, `clearedLines`, and the locked-piece count ("Pieces")
- **AND** the line has no "MainStatistics" title above it
- **AND** no level line and no secondary statistics panel appear in the top area
- **AND** the next-piece preview is not rendered while the preview setting is off

#### Scenario: The next piece renders leftmost in the row

- **GIVEN** a session whose next-piece preview is enabled
- **WHEN** the statistics line renders
- **THEN** the next-piece preview is the leftmost item in the line
- **AND** the preview keeps a constant size as the next piece changes, so the line does not grow or shrink

#### Scenario: The pieces counter is a drop-down toggle

- **GIVEN** the gameplay screen with the pieces statistics popup closed
- **WHEN** the player looks at the statistics line
- **THEN** the "Pieces" counter is rendered as a button showing the locked-piece count and a collapsed chevron
- **AND** activating it expands the chevron and opens the pieces statistics popup
- **AND** activating it again collapses the chevron and closes the popup

#### Scenario: The HUD updates after a state change

- **GIVEN** a move, drop, or tick that changes the session
- **WHEN** the returned session renders
- **THEN** the statistics line reflects the updated score, lines, and locked-piece count
- **AND** an enabled next-piece preview reflects the updated `nextPieceKey`

#### Scenario: The main board names the player

- **GIVEN** a page whose main board runs a player game with no name entry in progress
- **WHEN** the gameplay screen renders in the `playing`, `paused`, or `game-over` phase
- **THEN** the name line above the statistics reads `Player01`

#### Scenario: The main board names the demo engine

- **GIVEN** a main board whose attract demo is planned by the `random` engine
- **WHEN** the gameplay screen renders in the `demo`, `demo-paused`, or `demo-over` phase
- **THEN** the name line above the statistics reads `Random`

#### Scenario: The name follows a swapped demo board

- **GIVEN** an attract demo on the main board planned by `random`
- **WHEN** the player double-clicks a demo board playing `delphi5`
- **THEN** the name line above the statistics reads `Delphi 5`
- **AND** the demo-board slot that received the previous main session names `Random`

#### Scenario: The name returns to the player after the demo

- **GIVEN** an attract demo whose name line reads `Random`
- **WHEN** the player starts a game
- **THEN** the name line reads `Player01`

## ADDED Requirements

### Requirement: The pause keys toggle pause and resume

The game key mapping SHALL map the `Control` key to the `togglePause` action in the `playing`, `paused`, `demo`, and `demo-paused` phases. The `Control` key SHALL map to no action in `game-over` and `demo-over`. The game key listener SHALL swallow a repeated `Control` keydown event and SHALL dispatch no action for it, so a held `Control` key toggles the pause once. The `p` key SHALL keep its `togglePause` mapping. In `paused` and `demo-paused`, `Space` SHALL map to the `resume` action. `Space` SHALL keep its existing action in every other phase. In `demo-paused`, `Enter` SHALL map to the `start` action. The `Settings` hint SHALL list `Ctrl/P pause` and the `Space` resume key.

#### Scenario: Ctrl pauses a player game

- **GIVEN** a state in the `playing` phase
- **WHEN** the player presses `Control`
- **THEN** the listener dispatches `togglePause`
- **AND** the reducer enters the `paused` phase

#### Scenario: Ctrl pauses and resumes the demo

- **GIVEN** a state in the `demo` phase
- **WHEN** the player presses `Control`
- **THEN** the reducer enters the `demo-paused` phase
- **AND** a second `Control` press returns the phase to `demo`

#### Scenario: A held Ctrl key toggles once

- **GIVEN** a state in the `playing` phase
- **WHEN** a `Control` keydown event carries `repeat` `true`
- **THEN** the listener swallows the event
- **AND** it dispatches no action

#### Scenario: Ctrl maps to nothing after game over

- **GIVEN** a state in the `game-over` or `demo-over` phase
- **WHEN** the player presses `Control`
- **THEN** the mapping answers no action

#### Scenario: Space resumes a paused game

- **GIVEN** a state in the `paused` or `demo-paused` phase
- **WHEN** the player presses `Space`
- **THEN** the listener dispatches `resume`

#### Scenario: Space stays the hard drop while playing

- **GIVEN** a state in the `playing` phase
- **WHEN** the player presses `Space`
- **THEN** the mapping answers the `drop` action

#### Scenario: Enter starts a player game from the paused demo

- **GIVEN** a state in the `demo-paused` phase
- **WHEN** the player presses `Enter`
- **THEN** the mapping answers the `start` action

### Requirement: The pause overlay shows Resume and the admin board

The UI SHALL render the pause overlay in the `paused` and `demo-paused` phases while the statistics popup is closed and no replay start is pending. The overlay SHALL show the title `Paused` in `paused` and `Demo paused` in `demo-paused`. It SHALL show a `Resume` button that dispatches the `resume` action and carries the tooltip `Resume (Space)`. It SHALL show the hint line `Space resumes · Ctrl pauses`. The overlay SHALL show the compact board of the main session only when the signed-in user has `isAdmin` `true`. The admin board SHALL carry a label with the main board name and the phase. The admin board SHALL take no pointer input and SHALL record no action. The overlay SHALL show no board for a guest or for a user with `isAdmin` `false`. The overlay SHALL hide while the statistics popup is open. The Pause button SHALL be enabled in the `playing`, `paused`, `demo`, and `demo-paused` phases, and its label SHALL read `Resume` in the two pause phases.

#### Scenario: A signed-in admin sees the board in the pause overlay

- **GIVEN** a paused demo and a signed-in user with `isAdmin` `true`
- **WHEN** the pause overlay renders
- **THEN** the overlay shows the compact board of the main demo session
- **AND** the board label carries the engine name and the phase

#### Scenario: A guest or a non-admin sees no board

- **GIVEN** a paused demo and a user with `isAdmin` `false` or a guest page
- **WHEN** the pause overlay renders
- **THEN** the overlay shows the title, the `Resume` button, and the hint
- **AND** the overlay shows no board

#### Scenario: A click on Resume resumes the game

- **GIVEN** the pause overlay in the `paused` or `demo-paused` phase
- **WHEN** the player clicks `Resume`
- **THEN** the UI dispatches the `resume` action
- **AND** the phase returns to `playing` or `demo`

#### Scenario: A paused demo shows the demo title

- **GIVEN** a state in the `demo-paused` phase
- **WHEN** the pause overlay renders
- **THEN** the overlay title reads `Demo paused`

#### Scenario: The statistics popup hides the pause overlay

- **GIVEN** a player game that the pause overlay shows
- **WHEN** the pieces statistics popup opens
- **THEN** the pause overlay hides
- **AND** the game stays paused until the popup closes

#### Scenario: The Pause button works in the demo

- **GIVEN** a state in the `demo` phase
- **WHEN** the Controls render
- **THEN** the Pause button is enabled
- **AND** a click enters the `demo-paused` phase
- **AND** the button label changes to `Resume`

