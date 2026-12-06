## RENAMED Requirements

- FROM: `### Requirement: A finished demo session is stored with its action log`
- TO: `### Requirement: A finished demo session is stored with its statistics`

- FROM: `### Requirement: A durable demo row keeps its opening fields and action plan`
- TO: `### Requirement: A durable AI session row keeps its statistics and opening fields`

## MODIFIED Requirements

### Requirement: A finished demo session is stored with its statistics

`DemoRunService` SHALL store one `PentixGame` for every game of a run. It SHALL
store one AI session result for every engine's session when that session reaches
`game-over`. The game SHALL be written before a session result that references
it. The result SHALL carry the session id, the engine's AI user id as `userId`,
the game id, the opening level as `level`, the seed column as `seedColumn`, the
status `game-over`, and the full `GameSessionStatistics` that playback reached.
It SHALL NOT store an action log, an action string, or a full board snapshot.

The service SHALL write each result once, after that session ends. It SHALL
submit one high-score row for that session after the result write. It SHALL NOT
write a result or a high-score row for a session that has not ended. A result
write failure SHALL fail the run, SHALL publish no standings, and SHALL keep the
rows that earlier finished sessions wrote. A high-score submission failure SHALL
fail the run in the same way and SHALL keep the session result that it already
wrote.

#### Scenario: One game seeds one result per engine

- **GIVEN** two stub engines and a run of `1` game
- **WHEN** the run completes
- **THEN** the store holds one new game row
- **AND** it holds two new AI session results
- **AND** each result reports its engine's AI user as `userId`

#### Scenario: A result is written once, when the session ends

- **GIVEN** a run with a stub engine that plays to `game-over`
- **WHEN** the run completes
- **THEN** each session id appears in the store exactly once
- **AND** no session row existed while the run was queued

#### Scenario: The result carries statistics and no actions

- **GIVEN** a stored AI demo session result
- **WHEN** its row is inspected
- **THEN** it holds the score, level, cleared lines, blocks, action counts, and
  piece counts of the finished session
- **AND** its action field is empty
- **AND** it holds no per-piece action string

#### Scenario: Every finished demo session reaches the AI table

- **GIVEN** a run of `1` game over two stub engines
- **WHEN** the run completes
- **THEN** the high-score table holds one `ai` row per finished session
- **AND** each row carries that session's `statistics.score`

#### Scenario: A storage failure fails the run

- **GIVEN** a session repository whose result write rejects
- **WHEN** a run reaches its first finished session
- **THEN** the run reports `failed`
- **AND** the snapshot carries the storage error message

#### Scenario: A high-score failure fails the run

- **GIVEN** a high-score repository whose `submit` rejects
- **WHEN** a run reaches its first finished session
- **THEN** the run reports `failed`
- **AND** the snapshot carries the storage error message
- **AND** the session result for that session is still stored

### Requirement: A durable AI session row keeps its statistics and opening fields

`DemoRunService` SHALL pass each finished demo session to the repository as one
AI session result. The SQLite implementation SHALL store that result as its
`level`, `seedColumn`, `status`, and one `statistics` field. The `statistics`
field SHALL hold the JSON form of `GameSessionStatistics`. The `actions` field
SHALL be empty. The row SHALL hold no piece id and no action code. The session
loader SHALL join the game row and SHALL return the statistics without replaying
an action log. The rebuilt result SHALL equal the session that live playback
reached in `status`, `statistics`, `id`, `userId`, and `gameId`.

#### Scenario: A stored AI row holds no action code

- **GIVEN** a finished demo session whose statistics hold score `1200`
- **WHEN** the SQLite session repository saves it
- **THEN** its `actions` field is empty
- **AND** its row holds the opening `level` and `seedColumn`
- **AND** its `statistics` field decodes to the session statistics

#### Scenario: A reload restores the statistics without a replay

- **GIVEN** a stored AI row whose `statistics` field holds a finished result
- **WHEN** the session repository loads that row
- **THEN** it returns the result with the stored statistics and status
- **AND** it returns no action log
- **AND** no action string is applied

#### Scenario: A human row keeps its action log

- **GIVEN** a stored human session row whose `actions` field holds `LTT|RC`
- **WHEN** the session repository loads that row
- **THEN** it returns the human action log unchanged
- **AND** its `statistics` and `status` fields stay null

#### Scenario: A missing game row fails the load

- **GIVEN** a session row whose `game_id` has no game row
- **WHEN** the session repository loads
- **THEN** it throws a `StorageError` that names the session

## REMOVED Requirements

### Requirement: A stored demo log replays to the state that live play reached

**Reason**: A finished AI session no longer stores an action log, so there is no
stored demo log to replay after a restart. The statistics are the durable result.

**Migration**: No production data exists. Delete the local dev data file and let
the next start create the new session table.
