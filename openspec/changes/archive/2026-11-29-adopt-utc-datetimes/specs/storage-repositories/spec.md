## ADDED Requirements

### Requirement: A stored achievement date is a UTC date string

The SQLite store SHALL write `high_scores.achieved_at` as the UTC date string of
the row, and it SHALL keep the column type. The read of one high-score row SHALL
accept only a value that holds the form `YYYY-MM-DDTHH:mm:ss.sssZ`. The read
SHALL pass the value through `isUtcDate` before it returns the row. A value in
another form SHALL fail the load with a `StorageError` whose message names the
session id. The in-memory store SHALL reject the same value, so both
implementations accept one form.

#### Scenario: The reader accepts the UTC form

- **GIVEN** a stored row whose `achieved_at` is `2026-11-29T10:00:00.000Z`
- **WHEN** the repository loads the row
- **THEN** it returns the row with `achievedAt` equal to that string

#### Scenario: The reader rejects a local form

- **GIVEN** a stored row whose `achieved_at` is `2026-11-29T10:00:00`
- **WHEN** the repository loads the row
- **THEN** it throws a `StorageError`
- **AND** the message names the session id

#### Scenario: The reader rejects an offset form

- **GIVEN** a stored row whose `achieved_at` is
  `2026-11-29T14:00:00.000+04:00`
- **WHEN** the repository loads the row
- **THEN** it throws a `StorageError`
- **AND** the message names the session id

#### Scenario: An earlier row keeps its bytes

- **GIVEN** a data file that this build wrote
- **WHEN** a new store opens the file
- **THEN** every `achieved_at` value keeps its bytes
- **AND** the load reports no error
