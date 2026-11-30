## MODIFIED Requirements

### Requirement: A session is recorded as piece ID plus ordered actions

A session's recorded representation SHALL consist of the active piece's numeric ID and the ordered sequence of actions applied to it. The system SHALL NOT require storing the full board state after every action. The record SHALL carry an optional `level`, which is the session's opening level, and an optional `seedColumn`, which is the column of a demo seed mino. A live human session log SHALL omit both fields. An imported human session log SHALL carry `level` and SHALL omit `seedColumn`, because its replay needs the level of the local game. A demo session log SHALL carry both fields.

#### Scenario: The log is minimal

- **GIVEN** a session that has been played
- **WHEN** its recorded representation is inspected
- **THEN** it contains the piece ID and the ordered actions, not a per-action board snapshot

#### Scenario: A demo log names its opening state

- **GIVEN** a demo session that started at level `9` with a seed mino in column `7`
- **WHEN** its log is inspected
- **THEN** the log reports `level` `9` and `seedColumn` `7`

#### Scenario: A live human log carries no demo fields

- **GIVEN** a human session that a player played through the session endpoints
- **WHEN** its log is inspected
- **THEN** the log reports neither `level` nor `seedColumn`

#### Scenario: An imported human log carries its level

- **GIVEN** an imported session that opened at level `6`
- **WHEN** its log is inspected
- **THEN** the log reports `level` `6`
- **AND** it reports no `seedColumn`
