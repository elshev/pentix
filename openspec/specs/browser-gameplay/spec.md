# browser-gameplay Specification

## Purpose

Define the interactive browser gameplay client. The client renders the shared board at its stored dimensions with `26.4px` minos (`19.2px` on small screens). It translates player input into shared `pentix-core` engine operations and runs the gravity loop. It shows a title-less statistics row above the board. The `Pieces` counter in that row opens a pieces statistics popup that pauses the game. The client names the main board's occupant (`Player01` or the demo engine) in a line above those statistics. It aligns the gameplay area `4` px past the PENTIX header on each side. It places every on-screen control and the level selector below the board. It manages the demo (including its post-game-over delay) / playing / paused / game-over / restart states.
## Requirements
### Requirement: The browser renders the shared board and active piece

The browser gameplay UI SHALL render the current session's board at its stored `width`-by-`height` dimensions. The UI SHALL color each occupied cell by its `pieceKey`. The UI SHALL overlay the active piece's minos at the cells derived from the active piece origin and its occupied offsets. Each rendered mino SHALL measure `26.4` by `26.4` pixels at desktop widths. Each rendered mino SHALL measure `19.2` by `19.2` pixels when the viewport is `900px` wide or narrower. Neither case SHALL change the number of rendered rows or columns.

#### Scenario: The board and spawn piece render on an empty board

- **GIVEN** a session with an empty default board and an active piece at the spawn origin
- **WHEN** the UI renders the board
- **THEN** it draws a `12` x `22` grid with no occupied cells
- **AND** it draws the active piece's minos at the spawn-derived cells

#### Scenario: Occupied cells and the active piece render together

- **GIVEN** a session whose board has occupied cells and an active piece
- **WHEN** the UI renders the board
- **THEN** each occupied cell is colored by its `pieceKey`
- **AND** the active piece's minos are drawn at the cells derived from its origin and offsets

#### Scenario: Each mino renders at the desktop cell size

- **GIVEN** a default `12` x `22` session board
- **WHEN** the UI renders the board at a desktop width
- **THEN** every cell is laid out at `26.4` by `26.4` pixels
- **AND** the grid still renders exactly `12` columns and `22` rows

#### Scenario: Each mino shrinks at the small breakpoint

- **GIVEN** a default `12` x `22` session board
- **WHEN** the UI renders the board at a viewport `900px` wide or narrower
- **THEN** every cell is laid out at `19.2` by `19.2` pixels
- **AND** the grid still renders exactly `12` columns and `22` rows

### Requirement: Player controls map to shared engine operations

The browser gameplay UI SHALL translate player input into the shared `GameSessionEngine` operations — `move`, `rotate`, and `drop` (hard drop). The client has no manual soft drop: a piece descends only through gravity ticks and hard drops. Keyboard keys and on-screen buttons SHALL trigger the same operations. The client plays its session locally and SHALL NOT call `PentixServer`. The client records no session action log. The log defined by `session-replay` covers the browser import and the demo runs.

The game key listener SHALL dispatch no action while a modal view is open, and it SHALL leave that key to the modal (`modal-view`).

#### Scenario: Move controls shift the active piece

- **GIVEN** an active session
- **WHEN** the player presses left/right or taps the corresponding on-screen button
- **THEN** the UI invokes `engine.move` with `'left'` or `'right'`
- **AND** the UI renders the returned session

#### Scenario: Rotate controls rotate the active piece

- **GIVEN** an active session
- **WHEN** the player presses the rotate key or taps the rotate button
- **THEN** the UI invokes `engine.rotate` with the mapped direction
- **AND** the UI renders the returned session

#### Scenario: Hard drop drops the active piece

- **GIVEN** an active session
- **WHEN** the player triggers hard drop
- **THEN** the UI invokes `engine.drop`
- **AND** the UI renders the returned session

#### Scenario: There is no soft drop

- **GIVEN** an active session whose piece can still fall
- **WHEN** the player presses the down arrow, which is bound to no control
- **THEN** the piece does not move down and the UI invokes no `engine.tick`
- **AND** the piece descends only when the gravity interval elapses or through a hard drop

#### Scenario: A modal view blocks every game key

- **GIVEN** an open high-score dialog and a game-over board
- **WHEN** the player presses Enter, Space, or a digit
- **THEN** the listener dispatches no action
- **AND** the listener calls no `preventDefault`
- **AND** the game stays in the game-over phase

### Requirement: Gravity advances the active piece on a level-based schedule

During active play, the UI SHALL invoke `engine.tick` on an interval that matches the Delphi schedule `1000 − 100 × level` milliseconds. The interval is `1000` ms at level `0` down to `100` ms at level `9`. The duration therefore decreases as the session's level increases. The loop SHALL stop while paused or game-over.

#### Scenario: A tick advances the active piece

- **GIVEN** a playing session
- **WHEN** the gravity interval elapses
- **THEN** the UI invokes `engine.tick` and renders the returned `{ game, session }`

#### Scenario: Higher levels tick faster

- **GIVEN** a session at a higher level than another
- **WHEN** the gravity intervals for both levels are compared
- **THEN** the higher-level interval is shorter than the lower-level interval
- **AND** the interval is `1000` ms at level `0`, `500` ms at level `5`, and `100` ms at level `9`

#### Scenario: No ticks while paused or game-over

- **GIVEN** a paused or game-over session
- **WHEN** time elapses
- **THEN** no tick is dispatched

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

### Requirement: Gameplay delegates to the shared engine without local re-implementation

The browser UI SHALL NOT reimplement movement, rotation, locking, scoring, line clearing, or game-over. All gameplay mutation SHALL go through the shared `GameSessionEngine` and `pentix-core` factories so browser behavior matches the server.

#### Scenario: Browser behavior matches the shared engine

- **GIVEN** any gameplay action processed by the UI
- **WHEN** the resulting state is inspected
- **THEN** the state was produced by the shared engine and matches its output for the same input

### Requirement: The game-over overlay shows restart and demo hotkeys as tooltips

On game-over, the game-over overlay SHALL show a title and a restart button and a `Demo` button. The restart button SHALL read `Play again` when the finished player game started as a fresh game. It SHALL read `New game` when the finished player game started from a high-score replay. That action starts a fresh game rather than replaying the same stored game. The overlay exposes the button hotkeys as popup tooltips (hover tooltips) rather than inline text on the buttons. The restart button's tooltip SHALL name its visible label and the `Enter` hotkey. The overlay SHALL NOT include the statistics popup or a keyboard hint row. The pieces statistics popup shows the statistics instead.

#### Scenario: The buttons expose hotkeys as tooltips

- **GIVEN** a fresh player game that reached game-over
- **WHEN** the overlay renders
- **THEN** `Play again` shows its `Enter` hotkey in a popup tooltip on hover
- **AND** `Demo` shows its `Space` hotkey in a popup tooltip on hover
- **AND** the statistics appear in the pieces statistics popup rather than in the overlay

#### Scenario: A replay game over names the fresh action

- **GIVEN** a player game that started from a high-score replay and reached game-over
- **WHEN** the overlay renders
- **THEN** the restart button reads `New game`
- **AND** its tooltip reads `New game (Enter)`
- **AND** the overlay shows no `Play again` label

### Requirement: Game-over actions wait for a short cooldown

After a player game reaches game-over, the browser gameplay UI SHALL immediately render the game-over overlay. The UI SHALL keep the final locked board visible. The UI SHALL ignore some requests until a fixed cooldown (`700` ms) elapses. The ignored requests are a new player game (`start`/`restart`), entry to the demo, and a game start from a level button. The cooldown SHALL apply wherever the client leaves the game-over phase. The keyboard hotkeys, the overlay buttons, and the level buttons are therefore blocked equally. The restart button, under its `Play again` or `New game` label, and the `Demo` button SHALL render disabled while the cooldown runs and SHALL enable once it elapses. The cooldown SHALL also delay the attract demo's automatic restart. A demo that reaches game-over keeps its final board for the same delay before the next demo starts.

#### Scenario: Stray input right after game over is ignored

- **GIVEN** a player session that just reached game-over and whose cooldown has not yet elapsed
- **WHEN** the player presses `Enter`, presses `Space`, activates the Restart control, or activates a level button
- **THEN** the client stays in the game-over phase
- **AND** the final board and collected statistics are unchanged

#### Scenario: Overlay actions are disabled during the cooldown

- **GIVEN** a player game in the game-over phase before the cooldown elapses
- **WHEN** the overlay renders
- **THEN** the restart button and `Demo` render as disabled buttons
- **AND** they still expose their `Enter` and `Space` hotkeys as popup tooltips

#### Scenario: Actions work once the cooldown elapses

- **GIVEN** a player game in the game-over phase after the cooldown elapses
- **WHEN** the player presses `Enter`, presses `Space`, or activates the corresponding overlay button
- **THEN** the restart button, `Play again` or `New game`, starts a fresh player game in the playing phase
- **AND** `Space`/`Demo` starts a fresh demo session

#### Scenario: The demo also waits out the delay

- **GIVEN** an active demo session whose next tick or drop produces `status` `'game-over'`
- **WHEN** that result is applied
- **THEN** the client keeps the demo's final board for the `700` ms delay
- **AND** starts a fresh demo session once the delay elapses
- **AND** no game-over overlay is presented meanwhile

### Requirement: The page header shows only the PENTIX wordmark

The browser UI page header SHALL render only the `PENTIX` wordmark and SHALL NOT render an eyebrow line, a tagline heading, or an explanatory paragraph. The wordmark SHALL be rendered larger than any other page text, so it remains the single header element. The header SHALL stay compact — roughly `46px` tall at desktop widths — so it never pushes the board out of view.

#### Scenario: The header renders a single, compact wordmark

- **GIVEN** the gameplay page
- **WHEN** the header renders at a desktop width
- **THEN** it shows only the `PENTIX` wordmark
- **AND** it shows no tagline, eyebrow text, or explanatory paragraph
- **AND** the header block is roughly `46px` tall

### Requirement: The level buttons select the level, start a game, or retune the demo

The browser UI SHALL render a level selector of the ten levels `0`-`9` directly beneath the `Hard drop` control. The selector SHALL highlight the current session level. The current session level is `session.statistics.level` while a player game is playing or paused. Otherwise it is the configured starting level. The selector SHALL render nothing else — no label and no incremental level control. The configured starting level SHALL default to `9` and SHALL always be clamped to `0`-`9`.

Level selection SHALL behave as follows:

- A session created by the shared engine opens at level `1`. The client applies the configured starting level to the session it creates, so a first game starts at the configured level.
- While a player game is playing or paused, only the levels **above** the current session level SHALL be enabled. Choosing one raises the live session level through the client's session snapshot. It also becomes the configured starting level. The current and lower levels SHALL be disabled, because the engine raises the level every `30` locked pieces and lowering it would rewind that progression.
- During the attract demo, activating a level SHALL set the configured starting level. It SHALL also apply that level to the live demo session, so its gravity speed changes immediately. During the demo's post-game-over delay, activating a level SHALL set the configured starting level used by the next demo.
- In the game-over phase, activating a level SHALL start a fresh player game at that level. That activation SHALL be ignored while the game-over cooldown is still running.
- The `+` (or `=`) and `-` (or `_`) keys SHALL step the level by one. They follow exactly the same rules as the buttons, so `+` raises a running game while `-` is refused there. The `0`-`9` keys SHALL select the matching level while the client is not in the playing phase. While a player game is playing, those digits drive gameplay instead (`5`/`8` rotate, `7`/`9` move).

The engine owns level progression. It raises the level every `30` locked pieces up to `9` and never lowers it. The client only sets the level of the session it creates and may raise a live level. It SHALL NOT lower a level the engine has already raised.

#### Scenario: The current level is highlighted under Hard drop

- **GIVEN** a session whose `statistics.level` is `4`
- **WHEN** the bottom controls render
- **THEN** the level selector appears directly beneath the `Hard drop` button
- **AND** the `4` button is highlighted as the current level
- **AND** the selector contains only the ten level buttons

#### Scenario: The starting level defaults to nine

- **GIVEN** a freshly initialized gameplay client
- **WHEN** the client reads its default settings
- **THEN** the configured starting level is `9`
- **AND** the first player game it starts opens at level `9`

#### Scenario: A running game allows only raising the level

- **GIVEN** a playing (or paused) player game at level `3`
- **WHEN** the player looks at the level selector
- **THEN** levels `0`-`3` are disabled
- **AND** levels `4`-`9` are enabled
- **AND** activating level `6` sets the live session level and the configured level to `6`

#### Scenario: Lowering the level mid-game is refused

- **GIVEN** a playing game at level `6`
- **WHEN** a level selection for `2` arrives, from a level button or a level key
- **THEN** the session level stays `6`
- **AND** the session, phase, and settings are unchanged

#### Scenario: The plus key raises the level

- **GIVEN** a gameplay client whose configured starting level is below `9`
- **WHEN** the player presses `+` (or `=`)
- **THEN** the configured starting level increases by one
- **AND** is clamped to no more than `9`

#### Scenario: The minus key lowers the level outside a player game

- **GIVEN** a demo session, or a game-over screen, with a configured starting level above `0`
- **WHEN** the player presses `-` (or `_`)
- **THEN** the configured starting level decreases by one
- **AND** is clamped to no less than `0`

#### Scenario: Choosing a level during the demo retunes the demo

- **GIVEN** an active attract demo at level `2`
- **WHEN** the player activates the `6` level button or presses `6`
- **THEN** the demo session's `statistics.level` becomes `6`
- **AND** the configured starting level becomes `6`
- **AND** the demo keeps running at the faster schedule

#### Scenario: The chosen demo level carries into the next session

- **GIVEN** an active demo session whose level the player changed
- **WHEN** the player starts a player game, or the demo auto-restarts after its delay
- **THEN** the new session starts at the changed starting level

#### Scenario: Choosing a level after game over starts that level

- **GIVEN** a game-over screen whose cooldown has elapsed
- **WHEN** the player activates the `3` level button
- **THEN** a fresh player game starts in the playing phase
- **AND** its session level is `3`

#### Scenario: Stray level clicks during the cooldown are ignored

- **GIVEN** a game-over screen whose cooldown has not yet elapsed
- **WHEN** the player activates a level button
- **THEN** the client stays in the game-over phase
- **AND** the final board is unchanged

### Requirement: The attract demo restarts after the game-over delay

When the main board's demo session reaches `status` `'game-over'`, the browser UI SHALL keep that demo's final board visible. The UI SHALL stop advancing it. The UI SHALL NOT present the player-facing game-over overlay. The UI SHALL hold the final board until every demo board's session has also reached `'game-over'` or a swap brings an `active` session to the main board. Once the whole board set is over, the UI SHALL keep the finished boards visible for the same game-over delay as a player game. That delay is `GAME_OVER_COOLDOWN_MS`, or `700` ms, measured from the last board's end. The UI SHALL stop advancing the demo during that delay. The UI SHALL then start a fresh demo cycle without any player action. That cycle is a fresh main demo session and a fresh session for every demo board, all from one new `PentixGame`. The finished demo SHALL also accept a manual restart. Pressing Space while the main board holds a finished demo SHALL start that fresh demo cycle at once. That restart does not wait for the other boards or the delay. Enter SHALL still start a player game. Every demo restart SHALL use the currently configured starting level, and the main board SHALL keep the demo engine it was playing.

#### Scenario: The demo pauses on its final board

- **GIVEN** an active demo whose next step ends the demo game
- **WHEN** that result is applied
- **THEN** no fresh demo session is created yet
- **AND** the demo's final board and statistics stay rendered
- **AND** no game-over overlay appears

#### Scenario: The finished demo waits while another board still plays

- **GIVEN** a main demo that has reached its final board and a demo board whose session is still `active`
- **WHEN** the `700` ms delay elapses
- **THEN** no fresh demo session is created
- **AND** the main board keeps the finished demo's session and id
- **AND** the demo board keeps playing

#### Scenario: A fresh cycle starts after the last board ends

- **GIVEN** a board set whose main demo and every demo board have reached their final boards
- **WHEN** the `700` ms delay measured from the last board's end elapses
- **THEN** a fresh demo session starts on the main board with `status` `active`
- **AND** every demo board starts a fresh session too
- **AND** every new session id differs from the session it replaced
- **AND** they use the currently configured starting level

#### Scenario: Space starts the next demo at once

- **GIVEN** a finished main demo while a demo board still plays
- **WHEN** the player presses Space
- **THEN** a fresh demo cycle starts immediately, without waiting for that board or the delay
- **AND** the client stays in the demo phase
- **AND** Enter still starts a player game from the finished demo

#### Scenario: The demo delay ignores the level of the finished session

- **GIVEN** a finished demo at level `8` and a configured starting level of `3`
- **WHEN** the delay elapses
- **THEN** the new demo session starts at level `3`

### Requirement: The pieces statistics popup shows the session's action and per-piece counts

The browser UI SHALL render the engine-owned action counts and the per-piece lock counts in a pieces statistics popup. The popup opens beneath the statistics line when the player activates the Pieces drop-down toggle. The popup closes when the player activates the toggle again. The popup SHALL be closed on first render. While the popup is open, the main board SHALL be paused. Its gravity and the attract demo stop advancing, and the demo boards keep advancing. The paused overlay SHALL NOT be shown for a player game that the popup itself paused. Closing the popup SHALL resume a game it paused and SHALL leave an already-paused game paused.

The popup SHALL show a combined move count read from `session.statistics.actions.moves`. The engine sums the left and right moves and shows them without separate left/right values. The popup SHALL also show a rotate count read from `session.statistics.actions.rotates` and a drop count read from `session.statistics.actions.drops`. It SHALL show a counter for each of the 29 catalog pieces, read from `session.statistics.pieceCounts`. Each per-piece counter SHALL draw a small version of the piece whose minos are 5×5 pixels, with the count beside it. The counters SHALL wrap onto as many centred rows as the popup width requires, so that no counter overlaps another.

Every rendered value SHALL come from the current `PentixGameSession` snapshot, and the client SHALL NOT keep its own copies of the counters. The popup therefore updates in every phase, including the attract demo. A freshly started session shows zeroed values without any client-side reset step.

#### Scenario: The popup opens from the Pieces toggle and is closed by default

- **GIVEN** the gameplay screen
- **WHEN** it first renders
- **THEN** the pieces statistics popup is not rendered
- **AND** activating the Pieces toggle renders the popup beneath the statistics line. The popup shows a combined move count, a rotate count, and a drop count taken from the session statistics
- **AND** activating the toggle again hides it

#### Scenario: Opening the popup pauses a playing game

- **GIVEN** a playing session with gravity running
- **WHEN** the popup is opened
- **THEN** no further gravity ticks are applied while it stays open
- **AND** the paused overlay is not shown
- **AND** closing the popup resumes gravity

#### Scenario: Closing does not resume a manually paused game

- **GIVEN** a player game paused with the Pause control
- **WHEN** the popup is opened and then closed
- **THEN** the game stays paused

#### Scenario: Opening the popup suspends the demo

- **GIVEN** an active attract demo
- **WHEN** the popup is opened
- **THEN** demo advancement stops while it stays open
- **AND** closing the popup resumes the demo

#### Scenario: Opening the popup leaves the demo boards running

- **GIVEN** an open pieces statistics popup over a running player game and two active demo boards
- **WHEN** the demo boards' gravity intervals elapse
- **THEN** each demo board applies its next step
- **AND** the main board applies no gravity tick

#### Scenario: Per-piece counters use 5px minos and wrap to the popup width

- **GIVEN** the open pieces statistics popup
- **WHEN** the per-piece counters render
- **THEN** each catalog piece is drawn with 5×5-pixel minos and its count beside it
- **AND** the 29 counters wrap onto as many centred rows as fit the popup width without overlapping

#### Scenario: Player actions are reflected through the session snapshot

- **GIVEN** a playing game whose session has recorded move, rotate, and drop counts
- **WHEN** the player presses left, right, rotate, or drop
- **THEN** the popup shows the updated `moves`, `rotates`, and `drops` values returned by the engine
- **AND** the client does not increment any counter of its own

#### Scenario: The demo also shows statistics

- **GIVEN** an active demo session whose engine recorded actions
- **WHEN** the popup renders
- **THEN** it shows that demo session's move, rotate, drop, and per-piece counts
- **AND** the same counters are cleared when the demo session restarts after game over

#### Scenario: A freshly started session shows zeroed statistics

- **GIVEN** a newly started player or demo session
- **WHEN** the popup renders
- **THEN** it shows `0` moves, `0` rotates, and `0` drops
- **AND** it shows `0` for every catalog piece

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

### Requirement: The gameplay screen pairs the board-width main column with a demo-board rail

The browser gameplay UI SHALL arrange one main column whose width equals the board width. The main column holds the statistics line, the (popup) pieces statistics, the board, and the status line. It also holds the on-screen gameplay buttons, the level buttons, and the settings controls. The UI SHALL render the demo boards in a rail to the right of that column. The rail starts at the same top edge as the main column, so its first row is level with the statistics line. The rail SHALL lay the demo boards out in a grid of four slots per row and up to three rows — twelve slots. The grid fills from the rail's top-left corner. The rail SHALL reserve that space even while fewer boards are rendered, so the planned twelve-board wall needs no layout change. The UI SHALL render the on-screen gameplay buttons beneath the board. The buttons are `◀`, `⟳ Rotate`, `▶`, `Hard drop`, `Pause`/`Resume`, and `Restart`. The settings controls (`Rotation: clockwise|anticlockwise`, `Next piece: on|off`) SHALL render beneath the board as well. The level buttons SHALL render directly beneath `Hard drop`.

#### Scenario: Statistics stack above the board

- **GIVEN** the gameplay screen
- **WHEN** it renders
- **THEN** the statistics line renders directly above the board
- **AND** it shares the board's width
- **AND** the pieces statistics popup opens from that line, over the top of the board

#### Scenario: All buttons render beneath the board

- **GIVEN** the gameplay screen
- **WHEN** it renders
- **THEN** `◀`, `⟳ Rotate`, `▶`, `Hard drop`, the ten level buttons, `Pause`/`Resume`, and `Restart` render below the board
- **AND** the rotation-direction and next-piece controls render below the board as well

#### Scenario: The demo boards render to the right, starting level with the statistics

- **GIVEN** a viewport wider than the main column
- **WHEN** the gameplay screen renders
- **THEN** the demo boards render in a rail to the right of the main column
- **AND** the rail's top edge is level with the statistics line
- **AND** the boards fill the rail from its top-left corner
- **AND** the main column keeps the board's width and its stacked order

#### Scenario: The rail reserves room for twelve boards

- **GIVEN** the demo-board rail rendering the two current boards
- **WHEN** it lays out
- **THEN** it reserves four slots per row and three rows
- **AND** the rendered boards fill slots without reflowing or widening the main column

#### Scenario: Only the demo boards render beside the board

- **GIVEN** any gameplay phase, including demo, the demo delay, and game-over
- **WHEN** the gameplay screen renders at a viewport wider than the board column
- **THEN** no statistics, settings, or control panel occupies the space to the right of the main column
- **AND** the only content beside the main column is the demo-board rail

#### Scenario: Narrow viewports stack the rail

- **GIVEN** a viewport narrower than `760px`
- **WHEN** the gameplay screen renders
- **THEN** the demo-board rail stacks below the main column
- **AND** the main board keeps its cell size and its stored column and row count

### Requirement: The gameplay area aligns with the PENTIX header

The browser gameplay UI SHALL place the left edge of the gameplay area `4` px to the left of the PENTIX header's left edge. It SHALL place the right edge `4` px to the right of the header's right edge. The main column SHALL start at that left edge. The main column holds the statistics panel, the board, and the controls beneath it. The board therefore sits as far left as the header allows. The demo-board rail SHALL fill the remaining width up to that right edge. Where the viewport leaves no room for the overhang, the UI SHALL clip it rather than scroll it. The page therefore never gains a horizontal scrollbar. At the stacking breakpoint the rail SHALL move beneath the main column while the same left and right boundaries apply.

#### Scenario: The board starts 4px left of the header

- **GIVEN** a viewport wide enough for the shell to stay narrower than the screen
- **WHEN** the gameplay screen renders
- **THEN** the main column's left edge is `4` px left of the PENTIX header's left edge
- **AND** the board's left edge equals the main column's left edge

#### Scenario: The rail may reach 4px past the header

- **GIVEN** the gameplay screen
- **WHEN** the demo-board rail is measured
- **THEN** the gameplay area's right edge is `4` px right of the header's right edge
- **AND** the rail occupies the width between the main column and that right edge

#### Scenario: A narrow viewport does not scroll sideways

- **GIVEN** a viewport `800` px wide whose shell nearly fills the screen
- **WHEN** the gameplay screen renders
- **THEN** the document's scroll width equals its client width
- **AND** the main column keeps the same `4` px overhang, clipped where the viewport ends

#### Scenario: The stacked layout keeps the boundaries

- **GIVEN** a viewport at or below the stacking breakpoint
- **WHEN** the gameplay screen renders
- **THEN** the rail renders beneath the main column
- **AND** the gameplay area keeps the same `4` px overhang on both sides

### Requirement: The level readout shows an extra level as 9.1

The gameplay screen SHALL render one level readout for the main board's session.
The readout SHALL sit in the level-button group. It SHALL show the label that the
`pentix-core` level label rule answers for the session level and the session
extra level. The readout SHALL show `9` while the extra level is `0`, and it SHALL
show `9.1`, `9.2`, or `9.3` while the extra level is above `0`. The readout SHALL
carry the word `Level` before the label.

The readout SHALL follow the session that the main board shows, so the attract
demo shows the extra level of its own session. The level buttons SHALL keep the
ten values `0` to `9`, and the active button SHALL stay `9` at every extra level.

The controls SHALL NOT raise the level to an extra level. The `+` key, a digit
key, and a level button SHALL keep `statistics.level` at or below `9`. The extra
level SHALL stay unchanged, because the engine owns it.

#### Scenario: A fresh session shows level 9

- **GIVEN** a demo session at level `9` with `0` locked pieces
- **WHEN** the gameplay screen renders
- **THEN** the readout shows `Level 9`
- **AND** the level 9 button is the active button

#### Scenario: A long session shows level 9.1

- **GIVEN** a player session at level `9` with `500` locked pieces
- **WHEN** the gameplay screen renders
- **THEN** the readout shows `Level 9.1`
- **AND** the level 9 button is the active button

#### Scenario: The controls cannot reach an extra level

- **GIVEN** a player session whose readout shows `Level 9.3`
- **WHEN** the player presses `+` and activates the level 9 button
- **THEN** the readout still shows `Level 9.3`
- **AND** the level buttons stay ten buttons from `0` to `9`

#### Scenario: A new session starts below the extra levels

- **GIVEN** a finished session that reached extra level `1`
- **WHEN** the player activates the level 9 button
- **THEN** the new session opens at level `9` with extra level `0`
- **AND** the readout shows `Level 9`

### Requirement: A replay starts the board set on a stored game

`apps/pentix-web/src/engine/gameReducer.ts` SHALL accept one action
`{ type: 'replay', game, level }`. That action SHALL create one board set from the
supplied `PentixGame` instead of a new one, so every board plays the stored piece
sequence. The action SHALL keep the stored game id, because the import of the
finished replay names that game.

The action SHALL open the player session at `level`, clamped to the bounds of the
level selector. It SHALL open every demo-board session at the same clamped level,
with the seed of a demo session. It SHALL put the phase at `playing` and build the
demo boards in registry order. It SHALL also arm the game-over cooldown and advance
the gravity epoch by one. It SHALL open an empty player log that names the replay
level.

The state SHALL carry the replayed game as one value `replay` with `gameId` and
`level`. That value SHALL stay while the board set runs. A `start`, a `restart`, a
`demo`, and a `demoRestart` SHALL create a board set with no `replay` value, because
a game that the player starts is not a replay.

A replay SHALL replace a running player game as a `start` does, so the running
session ends and the server stores no row of it.

When the replay outlasts the stored piece sequence, the action SHALL extend that
sequence through the state's piece selector, as live play does. The import of the
finished replay SHALL then name the longer sequence.

#### Scenario: The board set plays the stored sequence

- **GIVEN** a stored game whose first piece id is `3`
- **WHEN** the client applies the `replay` action with that game
- **THEN** the main session draws the piece of id `3` first
- **AND** every demo board draws from the same sequence
- **AND** no piece id of the previous game survives

#### Scenario: The sessions open at the stored level

- **GIVEN** a replay target whose `level` is `4`
- **WHEN** the client applies the `replay` action
- **THEN** the main session reports level `4`
- **AND** every demo-board session reports level `4`
- **AND** the phase is `playing`

#### Scenario: The replay keeps the game id

- **GIVEN** a replay target whose `gameId` is `G`
- **WHEN** the player finishes the replay
- **THEN** the state carries `replay` with `gameId` `G`
- **AND** the import body names `G`

#### Scenario: A new game clears the replay

- **GIVEN** a finished replay with a stored `replay` value
- **WHEN** the player starts a game or the attract demo restarts
- **THEN** the state carries no `replay` value
- **AND** the board set draws from a new piece sequence

#### Scenario: An outlasted sequence extends

- **GIVEN** a stored game of `40` piece ids and a replay that plays `52` pieces
- **WHEN** the player locks the piece at index `40`
- **THEN** the board set holds a sequence of more than `40` ids
- **AND** the first `40` ids equal the stored ids

### Requirement: Player settings persist for a signed-in player
The browser client SHALL keep the game settings of a signed-in player on the server and in the browser cache. After the session read answers, `Game.tsx` SHALL read `GET /v1/users/{id}/settings` once. A successful answer SHALL apply the stored document and SHALL replace the cache entry of that user. A network failure or a `5xx` answer SHALL apply the cached document of that user when one exists, and SHALL keep `DEFAULT_USER_SETTINGS` when none exists. The applied document SHALL map `game.rotateDirection` to the rotation direction, `game.showNextPiece` to the next-piece display, and `game.startingLevel` to the configured starting level. It SHALL apply the stored starting level to the next started or restarted session, and it SHALL not rewind the level of a running session. The client SHALL map `highScores.showAi` to the shared `showAiScores` value of the score surfaces. A missing group or field SHALL keep the default from `DEFAULT_USER_SETTINGS`. A guest SHALL keep the current defaults in memory, SHALL read no cache entry, and SHALL send no settings request. A failed first read SHALL log the failure without writing settings. After the first read settles, every change of a game setting or of `showAiScores` SHALL write the full document to the cache of the signed-in user. The same change SHALL send one `PUT /v1/users/{id}/settings` with the full document. A `200` answer SHALL write the answered document and `updated` value to the cache again. The client SHALL send no `PUT` before that first read settles, so a fresh page never writes defaults over stored values. A `401` answer SHALL call the existing token-rejection path. A failed replace SHALL keep the local value and the cache entry. It SHALL log the failure and SHALL let the next change send the full document again. A logout SHALL return the game settings and `showAiScores` to their defaults, and SHALL keep that user's cache entry for a later offline start.

#### Scenario: A signed-in page applies the stored settings

- **GIVEN** a stored document with clockwise rotation, the next piece shown, and
  starting level `3`
- **WHEN** the session read answers and the settings read answers
- **THEN** the rotation control reads `clockwise`
- **AND** the next-piece control reads `on`
- **AND** the next started session opens at level `3`
- **AND** the cache entry for that user holds the answered document

#### Scenario: A failed first read applies the cached settings

- **GIVEN** a cached document with clockwise rotation, the next piece shown, and
  starting level `3`
- **WHEN** the session read answers and the settings read fails with a network error
- **THEN** the rotation control reads `clockwise`
- **AND** the next-piece control reads `on`
- **AND** the next started session opens at level `3`

#### Scenario: A failed first read without a cache keeps the defaults

- **GIVEN** a signed-in page with no cache entry
- **WHEN** the settings read answers `500`
- **THEN** the game uses the default settings
- **AND** the client writes no settings document

#### Scenario: A guest keeps the defaults and sends nothing

- **GIVEN** a page with no token
- **WHEN** the page plays a game and changes a setting
- **THEN** the client sends no settings request
- **AND** the client writes no cache entry
- **AND** the values live for the page only

#### Scenario: A fresh page sends no replace before the read

- **GIVEN** a signed-in page whose settings read is still in flight
- **WHEN** the page renders and starts its attract demo
- **THEN** the client sends no `PUT /v1/users/{id}/settings`
- **AND** the first `PUT` waits for the read to settle

#### Scenario: A setting change writes the cache and the full document

- **GIVEN** a signed-in page whose settings read answered
- **WHEN** the player turns the next piece off and then raises the level
- **THEN** each change writes the full document to that user's cache
- **AND** each change sends one PUT
- **AND** each body carries the rotation, the next-piece value, the starting
  level, and the AI setting

#### Scenario: A failed replace keeps the local value and the cache

- **GIVEN** a signed-in page whose settings read answered
- **WHEN** the player changes a setting and the PUT fails
- **THEN** the control keeps the new value
- **AND** the cache keeps the new document
- **AND** the client logs the failure
- **AND** the next change sends the full document again

#### Scenario: A refused token returns the page to the guest defaults

- **GIVEN** a signed-in page whose settings request answers `401`
- **WHEN** the client handles the answer
- **THEN** the page drops the token through the existing rejection path
- **AND** the game settings return to their defaults

#### Scenario: Logout returns the guest defaults

- **GIVEN** a signed-in page with stored game settings
- **WHEN** the player logs out
- **THEN** the rotation, next-piece, starting-level, and AI values return to the
  defaults
- **AND** the cache entry of that user keeps the last document
- **AND** the next guest change sends no request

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

### Requirement: The main demo board keeps a compact piece history

The browser SHALL keep a piece history for the main board while it runs the attract demo. One entry SHALL describe one locked piece as one compact JSON array of four or five items. Items `0` to `3` SHALL be the catalog `pieceId`, the angle step `angleStep`, the rotation point `row`, and the rotation point `column` of the locked piece. Item `4` SHALL be absent when the lock cleared no line. Item `4` SHALL list one `[row, cells]` pair per cleared row, in ascending row order. `row` SHALL be the row index before the clear. `cells` SHALL be base64 with one byte per board column, byte `0` for an empty cell, and byte `pieceId + 1` for a mino of that catalog piece.

A main demo lock SHALL append exactly one entry. A rail demo lock, a player tick, a player drop, a blocked action, and a tick that does not lock SHALL append no entry. A new session, a `start`, `restart`, `demo`, `replay`, or `demoRestart` action, and a `swapBoard` action SHALL clear the main history. A level change and a demo pause SHALL keep every entry.

The history SHALL live in page memory only. It SHALL NOT reach the server, the storage, or the client log. A stored document SHALL be one JSON object with `v` as the format version and `e` as the entry list. `PIECE_HISTORY_VERSION` SHALL be `1`. `encodePieceHistory` SHALL produce that object as JSON text. `decodePieceHistory` SHALL accept version `1` and SHALL reject any other version. It SHALL reject a malformed entry, a `pieceId` outside the catalog, an `angleStep` outside `0` to `3`, a negative row or column, and an empty cleared-line list. The JSON of one two-entry history SHALL be `{"v":1,"e":[[10,0,18,5],[1,1,21,5,[[21,"CwsLCwsCAgsLCwsL"]]]]}`.

#### Scenario: A main demo lock appends a four-item entry

- **GIVEN** a main demo board with an empty history
- **WHEN** a `demoTick` or `demoAction` locks a piece and clears no line
- **THEN** the main history holds one entry
- **AND** the entry is `[pieceId, angleStep, row, column]` of the locked piece
- **AND** the entry holds four items

#### Scenario: A lock with a line clear records the row and its colours

- **GIVEN** a main demo board whose lock fills row `21` and clears it
- **WHEN** the lock is applied
- **THEN** the entry holds the placement in items `0` to `3`
- **AND** item `4` holds `[21, cells]`
- **AND** `cells` decodes to the mino colour byte of every cell of row `21`
- **AND** the byte of a piece mino is `pieceId + 1`

#### Scenario: A non-locking operation adds no entry

- **GIVEN** a main demo board with entries
- **WHEN** a blocked `demoAction` or a `demoTick` that moves the piece down is applied
- **THEN** the main history keeps the same entries

#### Scenario: Rail demos and player games record nothing

- **GIVEN** a main demo board with a history
- **WHEN** a rail demo board locks a piece, or a player `tick` or `drop` locks a piece
- **THEN** the main history keeps the same entries
- **AND** no rail board state holds a history

#### Scenario: A new session and a swap clear the history

- **GIVEN** a main demo board whose history holds entries
- **WHEN** a `demoRestart` starts a new demo, or a `swapBoard` installs a rail session on the main board
- **THEN** the main history is empty

#### Scenario: A level change and a pause keep the history

- **GIVEN** a paused demo with a history
- **WHEN** the level selector chooses another level
- **THEN** the phase stays `demo-paused`
- **AND** the main history keeps its entries

#### Scenario: The history document carries version 1

- **GIVEN** the two-entry history of the example
- **WHEN** `encodePieceHistory` encodes it
- **THEN** the text equals `{"v":1,"e":[[10,0,18,5],[1,1,21,5,[[21,"CwsLCwsCAgsLCwsL"]]]]}`
- **AND** `decodePieceHistory` of that parsed object returns the entries

#### Scenario: An unknown version is rejected

- **GIVEN** a history object whose `v` is `2`
- **WHEN** `decodePieceHistory` reads it
- **THEN** it throws `Unsupported piece history version 2.`

#### Scenario: An entry outside the format is rejected

- **GIVEN** a version `1` document whose entry clears an empty line list
- **WHEN** `decodePieceHistory` reads it
- **THEN** it throws
- **AND** a non-catalog `pieceId`, an `angleStep` of `4`, or a negative row is rejected too

### Requirement: The main attract demo keeps a replay record

The browser SHALL keep a demo replay record for the main board while it runs the attract demo. The record SHALL hold a baseline `PentixGameSession` snapshot, one string of applied action codes in order, and an ascending list `pieceStarts` of action offsets. The action string SHALL use the `SESSION_ACTIONS` codes `T`, `L`, `R`, `C`, `A`, and `H`. `pieceStarts` SHALL start with `[0]`.

A main demo step SHALL append one code: `T` for a gravity tick and the plan code for a steering step. A `null` steering code SHALL append nothing. A blocked steering code SHALL stay in the record. A step that spawns the next piece SHALL append the new action count as the next piece start. A new demo SHALL start a record with the new main session as its baseline and an empty action string. A `swapBoard` action SHALL start a record with the arriving session as its baseline. A player session SHALL have no record. A rail demo step, a player move, a player tick, and a player drop SHALL append nothing. The record SHALL stay through `demo-paused`, `changeLevel`, and `applyGameSettings`. It SHALL live in page memory only and SHALL NOT reach the server, the storage, or the client log.

#### Scenario: A main demo tick appends T

- **GIVEN** an active main demo with a replay record
- **WHEN** a `demoTick` moves the active piece down without a lock
- **THEN** the action string gains one trailing `T`
- **AND** `pieceStarts` stays the same

#### Scenario: A main demo steering step appends its plan code

- **GIVEN** an active main demo with a replay record
- **WHEN** a `demoAction` applies `L`, `R`, `C`, `A`, or `H`
- **THEN** the action string gains that code
- **AND** a `null` action leaves the record unchanged
- **AND** a blocked code still adds its character

#### Scenario: A spawn adds the next piece start

- **GIVEN** a replay record with `N` action characters
- **WHEN** a locking step with code `H` or `T` spawns the next piece
- **THEN** the action string holds `N + 1` characters
- **AND** `pieceStarts` ends with `N + 1`

#### Scenario: Rail and player steps leave the record unchanged

- **GIVEN** a main demo with a replay record
- **WHEN** a rail demo board takes a step, or a player move, tick, or drop runs
- **THEN** the main replay record stays as it was

#### Scenario: A new demo or a swap starts a new baseline

- **GIVEN** a main demo with a replay record
- **WHEN** a new demo starts, or a `swapBoard` installs a rail session on the main board
- **THEN** the record baseline is that new main session
- **AND** the action string is empty
- **AND** `pieceStarts` is `[0]`

#### Scenario: A pause and a level change keep the record

- **GIVEN** a main demo with a replay record
- **WHEN** the demo pauses and the level selector chooses another level
- **THEN** the record keeps its baseline, action string, and piece starts

#### Scenario: The end of the record rebuilds the live demo board

- **GIVEN** a paused main demo and its replay record
- **WHEN** the replay view rebuilds the session at the end of the action string
- **THEN** the rebuilt board and active piece match the live main session
- **AND** when the level did not change since the baseline, its statistics match too

### Requirement: The demo pause overlay steps the replay actions and pieces

While the phase is `demo-paused` and the signed-in user has `isAdmin` `true`, the pause overlay SHALL render the compact board of the replay record at the cursor. It SHALL place four buttons below the board in this order: `<`, `<<`, `>`, and `>>`. Their accessible names SHALL be `Back one action`, `Back one piece`, `Forward one action`, and `Forward one piece`. The initial cursor SHALL be the end of the action string, so the board shows the current game state. A click SHALL set the cursor to the target and SHALL refresh the board at once.

`<` SHALL target one action back and SHALL be disabled at action `0`. `>` SHALL target one action forward and SHALL be disabled at the end of the action string. `<<` SHALL target the current piece start when the cursor is inside a piece. When the cursor is at the current piece start, `<<` SHALL target the previous piece start, or be disabled when none exists. `>>` SHALL target the next piece start above the cursor, or be disabled when none exists. The board SHALL show the session rebuilt from the baseline through the engine for the cursor.

A replay step SHALL change only the overlay view: the phase, the live session, its statistics, and the replay record SHALL stay unchanged. `Resume` SHALL return the live demo board. In `paused`, and for a guest or a user with `isAdmin` `false`, the overlay SHALL show no replay controls.

#### Scenario: The first frame shows the current game state

- **GIVEN** a paused demo with `isAdmin` `true` and a replay record
- **WHEN** the pause overlay renders
- **THEN** the cursor is at the end of the action string
- **AND** the board shows the live main session state

#### Scenario: Back and forward move one action

- **GIVEN** the replay cursor at an action count above `0` and below the end
- **WHEN** the admin clicks `<` and then `>`
- **THEN** `<` moves the cursor back one action
- **AND** `>` moves it forward one action

#### Scenario: Back one piece moves to the current piece start

- **GIVEN** the cursor inside a piece after its start
- **WHEN** the admin clicks `<<`
- **THEN** the cursor moves to that piece start

#### Scenario: Back one piece at a start shows the previous piece start

- **GIVEN** the cursor at a piece start that has an earlier piece start
- **WHEN** the admin clicks `<<`
- **THEN** the cursor moves to the previous piece start
- **AND** at the earliest piece start `<<` is disabled

#### Scenario: Forward one piece shows the next piece start

- **GIVEN** the cursor before a later piece start
- **WHEN** the admin clicks `>>`
- **THEN** the cursor moves to the next piece start
- **AND** when no later piece start exists `>>` is disabled

#### Scenario: A click refreshes the board

- **GIVEN** the pause overlay board at one cursor
- **WHEN** the admin clicks an enabled control
- **THEN** the board renders the session rebuilt for the new cursor

#### Scenario: The live demo stays unchanged

- **GIVEN** a paused demo and its live session statistics
- **WHEN** the admin clicks any control
- **THEN** the phase stays `demo-paused`
- **AND** the live session, its statistics, and the replay record stay unchanged
- **AND** `Resume` returns the live board and continues the demo

#### Scenario: Non-admin and player pauses show no controls

- **GIVEN** a paused demo with `isAdmin` `false`, a guest page, or a paused player game
- **WHEN** the pause overlay renders
- **THEN** the overlay shows no replay controls
- **AND** it shows no replay board

### Requirement: The demo pause overlay copies the selected piece plan state

While the phase is `demo-paused`, the signed-in user has `isAdmin` `true`, and a replay record exists, the pause overlay SHALL show a `Copy state` button below the replay controls. A click SHALL copy to the clipboard one valid JSON object with the keys `board`, `piece`, and `position` for the selected replay piece.

The selected piece SHALL be the piece block at the cursor. The greatest `pieceStarts` value not above the cursor SHALL start the block, and the next `pieceStarts` value SHALL end it. The board, `piece` orientations, and `position` SHALL equal `createDemoEngineInput` of the replay session at that piece start. A cursor inside a piece block SHALL keep the same copy input. `JSON.parse` of the copied text SHALL equal that input.

The button SHALL be absent for a guest, a user with `isAdmin` `false`, a player pause, or a missing record. A click SHALL change only the clipboard.

#### Scenario: Copy state holds the plan input at the piece start

- **GIVEN** a paused demo with `isAdmin` `true` and the cursor at a piece start
- **WHEN** the admin clicks `Copy state`
- **THEN** the clipboard holds valid JSON with `board`, `piece`, and `position`
- **AND** the parsed value equals `createDemoEngineInput` of the session at that piece start

#### Scenario: A cursor inside a piece keeps the same copy state

- **GIVEN** the cursor at an action after a piece start
- **WHEN** the admin clicks `Copy state`
- **THEN** the copied `board`, `piece`, and `position` equal the piece start input

#### Scenario: A cursor at the next piece start selects that piece

- **GIVEN** the cursor at a later `pieceStarts` value
- **WHEN** the admin clicks `Copy state`
- **THEN** the copied input belongs to that later piece

#### Scenario: Copy state works for an active piece

- **GIVEN** the selected piece has not locked yet
- **WHEN** the admin clicks `Copy state`
- **THEN** the button is enabled
- **AND** the clipboard holds the board, piece, and position at that piece start

#### Scenario: Non-admin and player pauses show no copy state button

- **GIVEN** a paused demo with `isAdmin` `false`, a guest page, or a paused player game
- **WHEN** the pause overlay renders
- **THEN** the overlay shows no `Copy state` button

### Requirement: The demo pause overlay copies an AI analysis task

While the phase is `demo-paused`, the signed-in user has `isAdmin` `true`, and a replay record exists, the pause overlay SHALL show a `Copy AI task` button below the replay controls. The button SHALL be enabled only when the selected piece has a later `pieceStarts` value.

When enabled, a click SHALL copy a text with three numbered blocks and a task list. Block 1 SHALL hold the board JSON. Block 2 SHALL hold one JSON object with `piece` and `position`. Block 3 SHALL hold the final piece position JSON with `pieceId`, `pieceKey`, `angleStep`, `row`, `column`, and `cells`. The final position SHALL come from the replay session one step before that later piece start.

The task list SHALL name `docs/pentix-demo-engine-rule.md`. It SHALL ask whether the final position is the best by that rule without reading the code. It SHALL ask why and what fix applies when it is not, then whether the algorithm can improve. When the selected piece has no later start, `Copy AI task` SHALL be disabled. A click SHALL change only the clipboard.

#### Scenario: A locked piece produces the analysis task

- **GIVEN** a paused demo with `isAdmin` `true` and the cursor on a locked piece
- **WHEN** the admin clicks `Copy AI task`
- **THEN** the clipboard holds three numbered blocks and the task list
- **AND** block 1 parses to the board JSON
- **AND** block 2 parses to the piece and position object
- **AND** block 3 parses to the final position with its cells

#### Scenario: The final position is the state before the locking tick

- **GIVEN** a selected piece with a later piece start
- **WHEN** the final position is built
- **THEN** its `pieceId`, `pieceKey`, `angleStep`, `row`, and `column` match the active piece one step before that later start
- **AND** its `cells` match that active piece's occupied board cells

#### Scenario: An active piece disables the AI task button

- **GIVEN** the selected piece has no later piece start
- **WHEN** the pause overlay renders
- **THEN** `Copy AI task` is disabled
- **AND** its title reads `The piece has not locked yet.`

#### Scenario: The cursor at a new piece start disables the AI task

- **GIVEN** the cursor at the first start of the active piece
- **WHEN** the overlay renders
- **THEN** `Copy AI task` is disabled
- **AND** moving to the previous piece start enables it

#### Scenario: A copy leaves the replay and live state unchanged

- **GIVEN** a paused demo at one replay cursor
- **WHEN** the admin clicks either copy button
- **THEN** the cursor, the phase, the live session, and the replay record stay unchanged

#### Scenario: Non-admin and player pauses show no AI task button

- **GIVEN** a paused demo with `isAdmin` `false`, a guest page, or a paused player game
- **WHEN** the pause overlay renders
- **THEN** the overlay shows no `Copy AI task` button

