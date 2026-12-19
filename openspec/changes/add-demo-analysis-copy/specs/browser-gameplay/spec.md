## ADDED Requirements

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
