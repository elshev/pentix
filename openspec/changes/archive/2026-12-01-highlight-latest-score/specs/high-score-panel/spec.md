## ADDED Requirements

### Requirement: The table marks the latest human score

`latestHumanSessionId(rows)` SHALL return the session id of the human row with the
greatest `achievedAt`. Two human rows of one date SHALL order by session id, and the
smaller id SHALL win. An answer with no human row SHALL answer `undefined`. An AI row
SHALL NOT win, whatever its date.

`HighScoreTable` SHALL mark that row with the class `scores__row--latest` and the title
`Latest score`. Every other row SHALL carry no marker. The marker SHALL follow a new
answer, so a later read moves it to the newer row.

#### Scenario: The newest human row wins

- **GIVEN** human rows dated `2026-11-29T10:00:00.000Z` and `2026-11-30T09:00:00.000Z`
- **WHEN** the client reads the answer
- **THEN** the marker names the `2026-11-30` row

#### Scenario: An AI row cannot win

- **GIVEN** one human row and an AI row with a later date
- **WHEN** the client reads the answer
- **THEN** the marker names the human row
- **AND** the AI row carries no marker

#### Scenario: One date orders by session id

- **GIVEN** two human rows with one date and session ids `b` and `a`
- **WHEN** the client reads the answer
- **THEN** the marker names session `a`

#### Scenario: An answer without a human row marks nothing

- **GIVEN** an answer that holds only AI rows
- **WHEN** the table renders
- **THEN** no row carries the marker

#### Scenario: A later import moves the marker

- **GIVEN** a table that marks one row
- **WHEN** a finished game imports and the panel reads again
- **THEN** the marker names the new row
- **AND** the earlier row carries no marker
