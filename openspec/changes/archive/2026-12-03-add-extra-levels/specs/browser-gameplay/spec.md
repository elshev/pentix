## ADDED Requirements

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
