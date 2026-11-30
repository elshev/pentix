## ADDED Requirements

### Requirement: A hidden rail keeps playing and takes no input

The right panel can show the high-score table in the rail's place. While that table is visible, the rail SHALL carry the `hidden` attribute. A hidden rail takes no space, no pointer event, no focus, and no accessibility node. A double-click SHALL therefore reach no board, and the board set SHALL keep its sessions.

Every demo-board session SHALL keep advancing on its own timer while the rail is hidden. A hidden board SHALL apply the same gravity and steering steps as a visible board. The rail SHALL render its sessions with the statistics they reached while hidden. A selection SHALL NOT create, replace, or reset a demo-board session, and SHALL NOT change the engine of a slot.

The attract demo gate SHALL count a hidden board the same way. The client SHALL wait for the last hidden board to reach `game-over` before it starts a fresh demo cycle.

#### Scenario: A hidden rail keeps playing

- **GIVEN** a rail hidden behind the high-score table
- **WHEN** the demo-board gravity intervals elapse
- **THEN** each active demo-board session applies its next step
- **AND** each session keeps its session id

#### Scenario: A selection changes no board

- **GIVEN** a running board set
- **WHEN** the operator selects `High scores` and later `Demo boards`
- **THEN** every slot keeps its engine
- **AND** every board shows the session it had before the selection
- **AND** that session holds the steps it applied while hidden

#### Scenario: A hidden board takes no double-click

- **GIVEN** an attract demo whose rail is hidden
- **WHEN** the operator clicks at the place of a demo board
- **THEN** no board receives the click
- **AND** the main session stays unchanged

#### Scenario: The restart gate counts a hidden board

- **GIVEN** a finished main demo and one hidden demo board that is still active
- **WHEN** the demo-board gravity intervals elapse
- **THEN** no fresh demo cycle starts
- **AND** the hidden board keeps advancing until it reaches `game-over`
