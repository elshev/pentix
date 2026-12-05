## MODIFIED Requirements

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
