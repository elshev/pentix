## ADDED Requirements

### Requirement: The level label comes from the core

The client SHALL compose the level readout through one `pentix-core` rule. That
rule SHALL take the session level and the session extra level, and it SHALL answer
the label text. The client SHALL NOT hold a second list of the extra-level
thresholds, and it SHALL NOT join the fraction of the level itself.

#### Scenario: One rule holds the label

- **GIVEN** the client sources
- **WHEN** a reader searches for the code that builds the level readout text
- **THEN** one `pentix-core` rule answers that text
- **AND** the client states no extra-level threshold of its own

#### Scenario: The readout reads the session values

- **GIVEN** a session whose level is `9` and whose extra level is `2`
- **WHEN** the client builds the readout text
- **THEN** it passes both values to the core rule
- **AND** the rule answers `9.2`
