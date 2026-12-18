## MODIFIED Requirements

### Requirement: The browser writes game and demo records from one event table

`apps/pentix-web/src/engine/logEvents.ts` SHALL export `GameLogEvent`, `describeGameEvent(previous, next)`, and `describeDemoBoardEvent(previous, next)`. A `GameLogEvent` SHALL carry `level`, `message`, and `context`. Each describe function SHALL return one event or `undefined`.

The phase and settings rows SHALL be these. A phase change SHALL win over a settings change, and a settings change SHALL win over a session level change. One state change SHALL write one record.

| Change | Level | Message | Context |
| --- | --- | --- | --- |
| `demo` or `demo-paused` to `playing` | `info` | `Game started` | `level` |
| `game-over` to `playing` | `info` | `Game restarted` | `level` |
| `playing` to `paused` | `info` | `Game paused` | `level`, `score` |
| `paused` to `playing` | `info` | `Game resumed` | `level`, `score` |
| `playing` or `paused` to `game-over` | `info` | `Game over` | `score`, `level`, `clearedLineCount`, `blockCount` |
| any phase except `demo-over` and `demo-paused` to `demo` | `info` | `Demo started` | `engineId` |
| `demo` to `demo-paused` | `info` | `Demo paused` | `engineId` |
| `demo-paused` to `demo` | `info` | `Demo resumed` | `engineId` |
| `demo` to `demo-over` | `info` | `Demo finished` | `engineId`, `demoBoardCount` |
| `demo-over` to `demo` | `info` | `Demo restarted` | `engineId` |
| `settings.rotateDirection` | `info` | `Rotation direction changed` | `rotateDirection` |
| `settings.showNextPiece` | `info` | `Next piece display changed` | `showNextPiece` |
| `settings.startingLevel` | `info` | `Starting level changed` | `level` |
| `session.statistics.level` | `debug` | `Level changed` | `level` |

A demo board status change from `active` to `game-over` SHALL write `Demo board finished` at `info` with `boardId`, `engineId`, `score`, `level`, and `clearedLineCount`.

`apps/pentix-web/src/games/pentix/useGameEventLog.ts` SHALL call `describeGameEvent` with the previous state and the next state in one effect, and it SHALL write the returned event to the page logger. `Game.tsx` and `DemoBoard.tsx` SHALL use it.

`DemoBoard.tsx` SHALL write `Demo boards swapped` at `info` with `boardId` and `engineId` when a caller swaps its board. The statistics popup SHALL write `Statistics opened` and `Statistics closed` at `debug` with `phase`.

A tick, a move, a rotation, or a frame SHALL write no record.

#### Scenario: A game start writes one record

- **GIVEN** a state in the `demo` phase
- **WHEN** the next state is in the `playing` phase
- **THEN** one event carries `info`, `Game started`, and the session level

#### Scenario: A game over carries the result

- **GIVEN** a state in the `playing` phase
- **WHEN** the next state is in the `game-over` phase
- **THEN** one event carries `info` and `Game over`
- **AND** its context carries `score`, `level`, `clearedLineCount`, and `blockCount`

#### Scenario: A demo pause writes one record

- **GIVEN** a state in the `demo` phase
- **WHEN** the next state is in the `demo-paused` phase
- **THEN** one event carries `info`, `Demo paused`, and the engine id

#### Scenario: A demo resume writes one record

- **GIVEN** a state in the `demo-paused` phase
- **WHEN** the next state is in the `demo` phase
- **THEN** one event carries `info`, `Demo resumed`, and the engine id

#### Scenario: A settings change writes one record

- **GIVEN** a state whose rotation direction is `counterclockwise`
- **WHEN** the next state holds `clockwise`
- **THEN** one event carries `Rotation direction changed` and `clockwise`

#### Scenario: A quiet tick writes nothing

- **GIVEN** a state in the `playing` phase
- **WHEN** the next state changes only the active piece
- **THEN** `describeGameEvent` returns `undefined`

#### Scenario: A finished demo board writes one record

- **GIVEN** a demo board in the `active` status
- **WHEN** the next board state holds the `game-over` status
- **THEN** one event carries `Demo board finished`, the board id, and the engine id
