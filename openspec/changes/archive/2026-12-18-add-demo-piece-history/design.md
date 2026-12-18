# Design: Compact piece history for the main attract demo

## Context

`GameState` holds the main session and the demo boards in
`apps/pentix-web/src/engine/gameReducer.ts`. The main attract demo advances in
`demoTick` and `demoAction`, both through `applyAdvance`. A lock happens inside
`lockAndClear` in `packages/pentix-core/src/session-engine.ts`: it places the
active piece cells on the board, removes every full row, and shifts the
surviving rows down. `statistics.blocks` grows by one on a lock.

The browser demo keeps no record that a later backward step can invert. The
`DemoActionLog` of an engine is a forward action string, and the headless
`SessionActionLog` needs a full replay from the opening game. Neither holds the
colours of a cleared row. A future step-by-step replay over the paused demo
board needs one compact record per locked piece.

## Goals / Non-Goals

**Goals:**

- Keep one compact entry per locked piece of the main demo board.
- Capture the piece's final placement and every cleared row with its mino
  colours.
- Store the history as one small versioned JSON document.
- Keep enough data for a later Forward and Back step.

**Non-Goals:**

- No `Back` button, no `Forward` button, no rewind view, and no overlay change.
  A later change adds the replay display.
- No history for the rail demo boards and no history for player games.
- No change to the server, the storage, the API, the session import, or the
  client log.

## Decisions

### D1. Only the main attract demo records a history

`GameState` gains `readonly history: readonly CompactPieceHistoryEntry[]`.
`DemoBoardState` gains no history field.

- `createInitialState` and `startSession` start the main history empty.
- A main demo lock appends one entry. `demoTick` and `demoAction` for
  `MAIN_BOARD_ID` reach `applyAdvance` only while the phase is `demo`, so the
  capture runs there and only there. `applyAdvance` calls from player `tick`
  and `drop` record nothing because the phase is `playing`.
- `applyDemoBoardAdvance` records nothing, so no rail demo board keeps a piece
  history.
- `swapBoard` starts the main history empty. The arriving rail session has no
  log, and the departing main log does not follow its session to the rail.
- `changeLevel` keeps the history, because a level change keeps the board.
- `demo-paused` keeps the history and adds nothing, because the pause holds
  every demo board.
- `applyGameSettings` keeps the main history, because the main session stays.

Why only the main demo: the pause overlay renders the main session, and the
operator inspects the main demo. A rail board has no replay surface and would
add memory for no reader.

### D2. One entry is a compact JSON array

The entry is a tuple of four or five items:

| Index | Value | Meaning |
| --- | --- | --- |
| `0` | `pieceId` | Catalog id of the locked piece (`PIECES_BY_KEY[key].id`) |
| `1` | `angleStep` | Angle step `0` to `3`, so the angle is `angleStep * 90` |
| `2` | `row` | Row of the piece rotation point at the lock |
| `3` | `column` | Column of the piece rotation point at the lock |
| `4` | cleared lines, optional | Omitted when the lock cleared no line. One `[row, cells]` pair per cleared row, in ascending row order |

`row` of a cleared line is the row index before the clear. `cells` is base64
with one byte per board column: `0` for an empty cell and `pieceId + 1` for a
mino of that catalog piece. This is the `Cell value` byte rule that
`encodeBoardCells` uses, so one reader serves both. A cleared row is full, so
its bytes are all nonzero.

Example with two entries. The first locks piece `10` at angle step `0`, origin row
`18`, column `5`, and clears nothing. The second locks the `2Line` piece `1` at
angle step `1`, origin row `21`, column `5`, and clears row `21`. That row holds
piece `10` in columns `0` to `4` and `7` to `11`, and the two piece `1` cells
in columns `5` and `6`:

```json
[[10,0,18,5],[1,1,21,5,[[21,"CwsLCwsCAgsLCwsL"]]]]
```

Why the tuple: a property name costs more than the value at this size, and the
position carries the meaning. Why the piece id and the angle step: the catalog
and `Piece` rebuild the exact mino cells from `(pieceId, angleStep, row, column)`.
The entry therefore stores four numbers instead of up to five cell pairs. Why
the line bytes: the clear needs the colour of every mino to redraw the row. One
base64 value per row is shorter than a key list.

### D3. The document carries a version

The stored JSON is one object with two short keys:

```json
{"v":1,"e":[[10,0,18,5],[1,1,21,5,[[21,"CwsLCwsCAgsLCwsL"]]]]}
```

`v` is the format version, and `e` is the entry list. This example is `62`
characters. A lock with no clear adds `12` characters after the first entry,
including the separating comma, while the values stay one or two digits long.

`packages/pentix-core/src/game-history.ts` exports `PIECE_HISTORY_VERSION = 1`,
`encodePieceHistory(entries)`, and `decodePieceHistory(value)`.
`encodePieceHistory` builds `{ v: 1, e: entries }` and returns its JSON text.
`decodePieceHistory` accepts a parsed value and returns a frozen entry list. It
rejects any `v` other than `1` and an `e` value that is not an array. It also
rejects a malformed entry, a `pieceId` outside the catalog, and an `angleStep`
outside `0` to `3`. It rejects a negative row or column and an empty
cleared-line list. A bad version answers
`Unsupported piece history version <value>.`

Why a version: the entry tuples have no field names, so a later format change
needs one marker that a reader can check. One object with `v` and `e` adds `10`
characters over a bare array and keeps the door open for a migration.

### D4. `pentix-core` captures one entry per lock

`capturePieceLock(sessionBefore, sessionAfter)` returns one entry when
`sessionAfter.statistics.blocks === sessionBefore.statistics.blocks + 1`,
otherwise `undefined`. It builds the placed grid from the before board and the
before active piece cells. It finds every full row in ascending order and
encodes each row from the placed grid. That row image includes the piece mino
cells, because `lockAndClear` removes the whole row after the placement. A
blocked action, a move, a rotation, and a tick that does not lock add no entry.

The placed grid and the full-row scan live in `packages/pentix-core/src/lock-grid.ts`.
`lockAndClear` and `capturePieceLock` both call them, so the two paths share one
rule. The cell byte rule lives in `pieceCellByte` in `compact-game.ts`, shared
with `encodeBoardCells`. The module imports no React or Node value, so the core
tests cover it without a browser.

### D5. The fields are enough for a later Forward and Back step

No step function is written in this change. The format holds what both
directions need:

- Back: rebuild the piece cells from `(pieceId, angleStep, row, column)`. Walk the
  original rows from `0` to `height - 1`, with the row pointer of the current
  board starting at `|C|`, and place each saved line at its row. Then set every
  piece cell to empty, including a piece cell in a cleared row. A cleared row
  image holds the placed piece mino, so that cell must become empty too. The
  settled cells of the row keep their colours, and the piece returns as the
  active piece at its final placement.
- Forward: place the piece cells again, remove the saved row indexes, and
  shift the rows above down. The saved row bytes let a reader compare the
  expected line.

Why the saved row keeps the piece mino: a reader can rebuild the exact placed
row. The Back step knows every cell that belongs to the piece from the
placement tuple.

### D6. Rejected alternative: replay from the opening action log

The browser could keep a `SessionActionLog` and rebuild an earlier state by
replaying from the opening game. This design rejected it. The replay needs the
whole opening game, seed column, level, and every action code, and it walks the
engine from the start for each step. The lock entry is the inverse of one
engine lock and costs one check per step.

### D7. Record flow

```mermaid
sequenceDiagram
    participant T as demo timer
    participant R as gameReducer
    participant H as capturePieceLock
    participant S as GameState.history
    T->>R: demoTick or demoAction for main
    R->>R: applyAdvance, phase demo
    R->>H: capturePieceLock(before, after)
    H-->>R: entry or undefined
    R->>S: append entry when a lock happened
    R->>R: rail step: no capture
    R->>R: player tick or drop: no capture
    R->>S: swapBoard or new session: empty list
```

## Risks / Trade-offs

- [A wrong entry corrupts a later step] -> the core tests capture a lock with a
  clear. They check the exact entry and the exact JSON document.
- [A long demo grows the history] -> one entry is about `12` to `40` JSON
  characters, and a new demo session clears it. No cap is set because the
  history dies with the page.
- [A format change breaks a reader] -> the `v` field rejects an unknown
  version with one error.
- [A swap loses the earlier main history] -> only the main demo logs, so the
  arriving rail session has no log to keep.
- [A cleared row cell is mistaken for a settled cell] -> the design and the
  later Back step remove every piece cell. That includes a cell in a cleared
  row.

## Migration Plan

1. No data migration. The history lives in page memory only.
2. Deploy the `pentix-core` and web builds together. The server needs no
   change and reads no history.
3. Rollback reverts the commit and rebuilds. No stored value and no browser
   storage key names the history.
4. Run `npm run test` and `npm run lint`. Run the STE linter on the changed
   specs and documents.

