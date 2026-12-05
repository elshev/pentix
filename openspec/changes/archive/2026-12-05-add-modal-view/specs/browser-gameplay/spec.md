## MODIFIED Requirements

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
