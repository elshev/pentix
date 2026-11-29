## MODIFIED Requirements

### Requirement: The backup file name is `<yyyyMMddHHmm>-pentix.db`

A backup file SHALL be named `<yyyyMMddHHmm>-pentix.db`. The stamp SHALL hold
the UTC calendar year, month, day, hour, and minute of the run, and every field
SHALL hold its two-digit form. The stamp SHALL come from the UTC clock, not from
the local clock. The name SHALL hold no other text. A name sort of the backup
directory SHALL therefore order the files by their creation instant, and a
daylight-saving change SHALL NOT repeat a name.

#### Scenario: The name carries the UTC minute

- **GIVEN** a run whose instant is `2026-11-28T15:30:00.000Z` and a machine zone
  of `UTC+04`
- **WHEN** the command writes the backup file
- **THEN** its name is `202611281530-pentix.db`
- **AND** the name uses the UTC hour, not the local hour

#### Scenario: Every field keeps two digits

- **GIVEN** a run whose instant is `2026-01-05T04:07:00.000Z`
- **WHEN** the command writes the backup file
- **THEN** its name is `202601050407-pentix.db`

#### Scenario: Two minutes give two files

- **GIVEN** two runs whose stamps fall in different minutes
- **WHEN** both runs finish
- **THEN** the backup directory holds two files
- **AND** the later name sorts after the earlier name

#### Scenario: A daylight-saving change does not repeat a name

- **GIVEN** two runs one hour apart across a local fall-back change
- **WHEN** both runs finish
- **THEN** each name holds its own UTC minute
- **AND** the second run writes a new file
