## ADDED Requirements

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
