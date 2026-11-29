## MODIFIED Requirements

### Requirement: A finished session enters the high-score table

`HighScoreService` SHALL submit one high-score row when a session changes to
`game-over`. The row SHALL carry the session id, the user id, the user name,
the user type, the session's `statistics.score`, and one achievement date. The
user type SHALL be `ai` or `human`. The achievement date SHALL be the server
clock value at submission, written as a UTC date string of `24` characters in
the form `YYYY-MM-DDTHH:mm:ss.sssZ`. `utcDateFromInstant` SHALL produce it from
the injected clock. `HighScoreRepository.submit` SHALL insert or update the row
by `session_id`, so a repeated submission SHALL NOT create a second row. A
session that is still `active` SHALL NOT enter the table. The score SHALL be a
non-negative integer.

#### Scenario: A finished human game enters the human table

- **GIVEN** a human session that reaches `game-over` with a score of `1200`
- **WHEN** the lifecycle submits the session
- **THEN** the table holds one row for that session
- **AND** the row carries the user name, type `human`, score `1200`, and the
  clock value as `achievedAt`
- **AND** `achievedAt` holds `24` characters and ends with `Z`

#### Scenario: An unfinished game waits

- **GIVEN** an `active` session with a score above every stored row
- **WHEN** the session saves an action
- **THEN** the table holds no row for that session

#### Scenario: A repeated submission updates one row

- **GIVEN** a stored row for session `S`
- **WHEN** the service submits session `S` again
- **THEN** the table still holds exactly one row for `S`
- **AND** the row carries the latest score and achievement date

#### Scenario: The stamp does not follow the machine zone

- **GIVEN** a server process whose machine zone is `Pacific/Kiritimati`
- **WHEN** a finished session submits a score
- **THEN** its `achievedAt` equals the UTC date string of the clock value
- **AND** no field holds a local wall clock
