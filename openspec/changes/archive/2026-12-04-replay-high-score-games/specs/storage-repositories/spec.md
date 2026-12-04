## ADDED Requirements

### Requirement: One session log and one score row can be deleted

`GameSessionRepository` SHALL expose `delete(sessionId)`, and
`HighScoreRepository` SHALL expose `delete(sessionId)`. Each call SHALL delete the
one row of that id and SHALL answer without an error when the store holds no row of
that id. The SQLite implementation SHALL delete through one statement on
`game_sessions` and one statement on `high_scores`. The in-memory implementation
SHALL drop the entry of the same map. A delete SHALL NOT change any other row, any
table schema, or `PRAGMA user_version`.

The replacement rule of `high-scores` is the one caller. It deletes the older
session log and the older score row of a replayed game.

#### Scenario: The store forgets one session

- **GIVEN** a store with one session log and its high-score row
- **WHEN** a caller deletes that session id from both repositories
- **THEN** the store holds no row of that id
- **AND** `load()` answers no entry of that id
- **AND** every other row stays

#### Scenario: A delete of an absent row answers

- **GIVEN** a store with no session of id `X`
- **WHEN** a caller deletes `X`
- **THEN** the call answers without an error
- **AND** the store keeps every row

#### Scenario: The two implementations agree

- **GIVEN** the in-memory store and a SQLite file with the same rows
- **WHEN** a caller deletes one session id from both stores
- **THEN** both `load()` answers hold the same entries
- **AND** the schema version stays `3`
