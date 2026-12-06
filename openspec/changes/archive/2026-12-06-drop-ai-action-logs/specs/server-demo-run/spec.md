## MODIFIED Requirements

### Requirement: A batch plays one session per registered engine per game

Each game of a run SHALL create one `PentixGame` through the server's id and
piece-selection seams. The service SHALL store that game through the game
repository. The game SHALL create one demo session for every engine registered in
the shared demo engine registry, in registration order. All sessions of one game
SHALL belong to that one game. In this way the engines at the same
`nextPieceIndex` hold the same pieces. A playback that extends the sequence SHALL
extend it for the engines that follow. Each session SHALL be created through the
shared demo-session factory, seeded with one settled mino and opened at the run's
demo starting level. Each session SHALL use the AI user of its engine as
`userId`. The run's engine set SHALL be fixed when the run starts and reported in
the snapshot. In this way a registry change during a batch does not add or remove
a competitor mid-run. When a session reaches `game-over`, the service SHALL store
its statistics and status through the session repository. It SHALL NOT store an
action log for that session.

#### Scenario: Every registered engine competes

- **GIVEN** the built-in registry with its nine engines
- **WHEN** a run starts
- **THEN** the snapshot lists those nine engine ids
- **AND** every one of them receives a session in every game
- **AND** every session names its engine's AI user

#### Scenario: One game, one piece sequence

- **GIVEN** a batch game whose engines have reached the same `nextPieceIndex`
- **WHEN** their sessions are compared
- **THEN** they report the same `gameId`
- **AND** they hold the same active and next piece keys

#### Scenario: Sessions keep their own play

- **GIVEN** two engines in the same batch game
- **WHEN** the game is played out
- **THEN** each session has a different session id
- **AND** each keeps its own board, statistics, and piece index
- **AND** each session result is stored under its own id when it ends
- **AND** no stored result holds an action log

#### Scenario: A new engine joins the field without server code changes

- **GIVEN** a registry that lists an additional engine module
- **WHEN** a run starts
- **THEN** the snapshot lists the extra engine id
- **AND** it receives a session in every game
- **AND** no `apps/pentix-server` code names that engine
