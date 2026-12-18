# Design: Demo replay record and pause controls

## Context

`GameState` holds the main session, the demo boards, and the main `history` from
`add-demo-piece-history`. That history records one entry per locked piece. It
has the final placement and the cleared rows, but no per-action codes. The
pause overlay shows the compact main board to an admin, and the board is a
frozen still.

The reducer receives every applied main demo step. `demoTick` applies one
gravity tick. `demoAction` applies one code from the engine plan or a `null`
when the plan is exhausted. Both reach `applyAdvance`. The shared
`applySessionAction` in `pentix-core` applies a single `T`, `L`, `R`, `C`, `A`,
or `H` code through the stateless `GameSessionEngine`. It answers the next
session and the merged game.

`GameState.game` keeps the opening board and the generated piece sequence. It
already holds every piece that the live main demo drew. A replay through
the recorded codes therefore finds every needed piece without a new draw.

## Goals / Non-Goals

**Goals:**

- Keep one replay record for the main attract demo with a baseline, applied
  codes, and piece start offsets.
- Rebuild the exact main session at any action count with the shared engine.
- Show the current state on the admin board in `demo-paused`.
- Add `<`, `<<`, `>`, and `>>` controls below that board, with bounds.
- Refresh the board after each click.

**Non-Goals:**

- No record for rail demo boards and no record for player games.
- No change to the live demo, its score, its level, or its phase during a
  replay step. The controls are a view.
- No change to `pentix-core`, the server, the storage, the API, the client log,
  or the compact piece history.
- No replay controls in the high-score dialog or in a player pause.

## Decisions

### D1. A demo replay record holds a baseline, codes, and piece starts

A new module `apps/pentix-web/src/engine/demoReplay.ts` defines:

```ts
interface DemoReplay {
  readonly baseline: PentixGameSession
  readonly actions: string
  readonly pieceStarts: readonly number[]
}
```

- `baseline` is the main session at action count `0`. It is a frozen session
  snapshot with its board, statistics, active piece, and piece indexes.
- `actions` is the flat string of applied session action codes in order. It
  uses `SESSION_ACTIONS` codes: `T`, `L`, `R`, `C`, `A`, and `H`.
- `pieceStarts` is the ascending list of action offsets where a piece starts.
  It always starts with `[0]`.

`createDemoReplay(baseline)` answers `{ baseline, actions: '', pieceStarts: [0] }`.

`appendDemoReplayStep(replay, sessionBefore, sessionAfter, code)` answers the
next record. A `null` code returns the same record. Any other code appends one
character. When `sessionAfter.nextPieceIndex` differs from
`sessionBefore.nextPieceIndex`, a piece spawned, so the append adds
`actions.length` as the next start offset. A blocked code is still appended, so
the record is the transcript of the applied plan. Replaying that blocked code
reproduces the same unchanged placement.

Why a baseline snapshot instead of opening fields: the snapshot carries the seed
mino, the opening level, and the piece indexes in one value. A board swap hands
the main board a session that already played on the rail. The snapshot records
that arriving state as the new start. Why the flat string: one code per step
gives a direct cursor and a small memory footprint.

### D2. Record rules follow the main attract demo

`GameState` gains `readonly demoReplay?: DemoReplay`.

- `createInitialState` and `startSession` set the record to
  `createDemoReplay(session)` when the phase is a demo phase. A player session
  has no record.
- `applyAdvance` appends a step when the phase is `demo` and the code is not
  `null`. `demoTick` passes `SESSION_ACTIONS.tick`. `demoAction` passes its
  action code. Player `tick` and `drop` run in the `playing` phase and pass no
  code.
- `demo-paused` adds nothing and keeps the record. `changeLevel` and
  `applyGameSettings` keep it.
- `swapBoard` sets `createDemoReplay(board.session)` with the arriving rail
  session, because that session has no earlier main-demo actions.
- Rail demo steps never touch the record.

### D3. The replay view rebuilds exact sessions from the shared engine

`createDemoReplayView(replay, game)` returns a view with `totalSteps` and
`sessionAt(step)`. `totalSteps` is `actions.length`.

The view replays the codes in order from `replay.baseline` with
`applySessionAction(session, game, code)`, and it merges each returned game. It
keeps one checkpoint session and game at each `pieceStarts` offset. A
`sessionAt(step)` call clamps the step to `0` to `totalSteps`, starts at the
greatest piece start not above `step`, and applies the remaining codes. One
click therefore replays only the actions of one piece. The result at
`totalSteps` equals the live main session before the pause.

The view never calls a piece selector. It relies on `GameState.game` holding
every piece of the recorded actions, which the live run generated. At
`totalSteps`, the rebuilt board and active piece match the live main session.
The statistics match too until a level change sets another live level.

### D4. The four controls move one cursor over the action string

`replayControlTargets(step, replay)` answers the target cursor for each control,
or `undefined` when that control is disabled:

| Control | Visible text | Accessible name | Target |
| --- | --- | --- | --- |
| Back one action | `<` | `Back one action` | `step - 1` when `step > 0`, otherwise disabled |
| Back one piece | `<<` | `Back one piece` | Current piece start when the cursor is inside a piece, otherwise the previous piece start, otherwise disabled |
| Forward one action | `>` | `Forward one action` | `step + 1` when `step < totalSteps`, otherwise disabled |
| Forward one piece | `>>` | `Forward one piece` | The next piece start above `step`, otherwise disabled |

The current piece start is the greatest `pieceStarts` value not above `step`.
The next piece start is the smallest `pieceStarts` value above `step`. A piece
start that a spawn added at the current action count counts as a start. Then
`>>` reaches the new piece in its starting position before that piece acts.

Example: `pieceStarts` is `[0, 5, 9]` and `actions.length` is `12`. At step
`12`, `<<` answers `9`, and `>` and `>>` are disabled. A second `<<` at `9`
answers `5`. At `5`, `>>` answers `9`. At `0`, `<` and `<<` are disabled.

### D5. The pause overlay hosts the cursor and the controls

`PauseOverlay` gains `game: PentixGame` and an optional `demoReplay` prop.
`Game.tsx` passes `state.game` and `state.demoReplay`.

When `phase` is `demo-paused`, `isAdmin` is `true`, and `demoReplay` is present:

- A local `cursor` state starts at `actions.length`, so the first frame shows
  the current game state.
- A memoized `createDemoReplayView(demoReplay, game)` answers
  `view.sessionAt(cursor)` for the board. `BoardView` renders that session.
- A control row sits below the board frame inside the card. Its four buttons
  carry the visible texts `<`, `<<`, `>`, and `>>` in that order. Each carries
  its accessible name and title from D4.
- A button is disabled when `replayControlTargets(cursor, demoReplay)` answers
  `undefined` for it. A click sets `cursor` to the target, so the next render
  shows the new session.

The board frame stays free of pointer input. The controls are separate buttons
below it. In `paused`, in a guest page, or for a non-admin user, the overlay
keeps its current content and shows no controls. `Resume` unmounts the overlay,
so the cursor resets to the live end on the next pause.

### D6. The controls are a view

A replay step changes only the overlay cursor. It does not dispatch a reducer
action. The phase stays `demo-paused`, the live session and its statistics stay
frozen, and the replay record stays as it was. `Resume` continues the live demo
from its frozen state, not from the shown cursor.

Why: the live session keeps score, level, piece indexes, the piece sequence,
and the rail imports. Stepping the view keeps those values intact. A later
change that resumes from a rewound state needs stored statistics and its own
spec.

### D7. Rejected alternatives

- Replay from the compact piece history: it stores only lock placements and
  cleared rows. It cannot split one piece into single actions.
- Store one session snapshot per action: memory grows with every tick. Piece
  start checkpoints keep the click cost inside one piece and the memory per
  piece.
- Reuse the headless `SessionActionLog` and `replayPentixGameSession` directly:
  that log replays from the opening game and needs opening fields. The browser
  record keeps a baseline snapshot and piece starts for step navigation.

### D8. Step flow

```mermaid
sequenceDiagram
    participant U as Admin
    participant O as PauseOverlay
    participant V as DemoReplayView
    participant B as BoardView
    U->>O: click Forward one action
    O->>O: replayControlTargets(cursor, replay)
    O->>O: setCursor(target)
    O->>V: sessionAt(cursor)
    V->>V: start at piece checkpoint, apply remaining codes
    V-->>O: view session
    O->>B: render view session
```

## Risks / Trade-offs

- [A board swap drops the earlier main replay] -> the swap installs a new
  baseline, and the controls start from that arriving session.
- [A level change during a pause changes the live session] -> the replay still
  rebuilds the same board and active piece from the old level. Its statistics
  keep the record level, and the live level applies on `Resume`.
- [A long demo adds many codes] -> the record is one string plus one number per
  piece start, and a new demo clears it.
- [A missing piece in the replay game] -> `GameState.game` merges every live
  extension, so every recorded spawn already has its piece.
- [A click rebuilds too much] -> checkpoints at piece starts keep one click
  inside one piece.

## Migration Plan

1. No data migration. The record lives in page memory only.
2. Deploy the web build. `pentix-core` and the server need no change.
3. Rollback reverts the commit and rebuilds. No stored value and no browser
   storage key names the record.
4. Run `npm run test` and `npm run lint`. Run the STE linter on the changed
   specs and documents.

