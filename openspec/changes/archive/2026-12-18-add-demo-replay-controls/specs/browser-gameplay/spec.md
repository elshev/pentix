## ADDED Requirements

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
