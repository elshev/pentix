## ADDED Requirements

### Requirement: A replay starts the board set on a stored game

`apps/pentix-web/src/engine/gameReducer.ts` SHALL accept one action
`{ type: 'replay', game, level }`. That action SHALL create one board set from the
supplied `PentixGame` instead of a new one, so every board plays the stored piece
sequence. The action SHALL keep the stored game id, because the import of the
finished replay names that game.

The action SHALL open the player session at `level`, clamped to the bounds of the
level selector. It SHALL open every demo-board session at the same clamped level,
with the seed of a demo session. It SHALL put the phase at `playing` and build the
demo boards in registry order. It SHALL also arm the game-over cooldown and advance
the gravity epoch by one. It SHALL open an empty player log that names the replay
level.

The state SHALL carry the replayed game as one value `replay` with `gameId` and
`level`. That value SHALL stay while the board set runs. A `start`, a `restart`, a
`demo`, and a `demoRestart` SHALL create a board set with no `replay` value, because
a game that the player starts is not a replay.

A replay SHALL replace a running player game as a `start` does, so the running
session ends and the server stores no row of it.

When the replay outlasts the stored piece sequence, the action SHALL extend that
sequence through the state's piece selector, as live play does. The import of the
finished replay SHALL then name the longer sequence.

#### Scenario: The board set plays the stored sequence

- **GIVEN** a stored game whose first piece id is `3`
- **WHEN** the client applies the `replay` action with that game
- **THEN** the main session draws the piece of id `3` first
- **AND** every demo board draws from the same sequence
- **AND** no piece id of the previous game survives

#### Scenario: The sessions open at the stored level

- **GIVEN** a replay target whose `level` is `4`
- **WHEN** the client applies the `replay` action
- **THEN** the main session reports level `4`
- **AND** every demo-board session reports level `4`
- **AND** the phase is `playing`

#### Scenario: The replay keeps the game id

- **GIVEN** a replay target whose `gameId` is `G`
- **WHEN** the player finishes the replay
- **THEN** the state carries `replay` with `gameId` `G`
- **AND** the import body names `G`

#### Scenario: A new game clears the replay

- **GIVEN** a finished replay with a stored `replay` value
- **WHEN** the player starts a game or the attract demo restarts
- **THEN** the state carries no `replay` value
- **AND** the board set draws from a new piece sequence

#### Scenario: An outlasted sequence extends

- **GIVEN** a stored game of `40` piece ids and a replay that plays `52` pieces
- **WHEN** the player locks the piece at index `40`
- **THEN** the board set holds a sequence of more than `40` ids
- **AND** the first `40` ids equal the stored ids
