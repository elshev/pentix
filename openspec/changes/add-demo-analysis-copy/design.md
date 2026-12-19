# Design: Copy the demo plan state and an AI analysis task

## Context

`add-demo-replay-controls` added `DemoReplay` and `createDemoReplayView` in
`apps/pentix-web/src/engine/demoReplay.ts`. The pause overlay admin board shows
`sessionAt(cursor)` and offers `<`, `<<`, `>`, and `>>`.

`createDemoEngineInput(session)` in `packages/pentix-core/src/demo-actions.ts`
builds the three `plan()` inputs from one session: `board` as `0`/`1` rows,
`piece` as the reachable orientations around the rotation point, and `position`
as that point. `docs/pentix-demo-engine-rule.md` states the Pentix comparison
rule.

The replay view can rebuild any action step. A piece block starts at one
`pieceStarts` offset and ends at the next offset. The piece locks on the tick
that spawns the next piece. The state one step before the next start holds the
piece at its final resting placement before the clear.

## Goals / Non-Goals

**Goals:**

- Select one demo piece from the replay cursor.
- Copy one valid JSON object with the three `plan()` inputs for that piece.
- Copy one task text with the board, the starting piece input, and the chosen
  final position, plus the three analysis tasks.
- Keep the formats pure and testable in one module.

**Non-Goals:**

- No change to the demo engine, the rule document, the replay record, or the
  live session.
- No clipboard history, toast, download, or server call.
- No analysis of a piece that has not locked yet. The final position does not
  exist until the locking tick.
- No copy buttons for a guest, a non-admin user, a player pause, or a missing
  replay record.

## Decisions

### D1. The cursor selects one piece block

`selectedDemoPiece(replay, cursor)` finds the selected piece. It takes the
greatest `pieceStarts` value not above `cursor` as `startOffset`. It takes the
next `pieceStarts` value above `startOffset` as `nextStartOffset`, or
`undefined` when none exists.

- `startOffset` is the piece's spawn state. The board at any cursor inside the
  block equals the board at `startOffset`, because moves, rotations, ticks, and
  a hard drop change only the active piece. Only the locking tick changes the
  board and starts the next block.
- `nextStartOffset` exists after the piece locked and spawned the next piece.
  The state at `nextStartOffset - 1` holds that piece as the active piece at its
  final resting placement, just before the locking tick.
- When `nextStartOffset` is absent, the selected piece is still active and has
  no final position.

The selected piece depends on the cursor only through the block that holds it.
Moving inside a block keeps the same selected piece and the same copy inputs.

### D2. `Copy state` copies the three `plan()` inputs

`demoPlanInput(replay, view, cursor)` rebuilds `view.sessionAt(start)` and
answers `createDemoEngineInput(session)`.

`buildCopyStateText(replay, view, cursor)` renders that input as one valid JSON
object:

```json
{
  "board": [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    "..."
  ],
  "piece": [
    [{"row": 0, "column": 0}, {"row": 0, "column": 1}]
  ],
  "position": {"row": 1, "column": 6}
}
```

Each board row and each orientation cell list stays on one line, so a `22 × 12`
board is about `25` lines instead of `270`. `JSON.parse` of the text equals the
`DemoEngineInput` value.

Why this object: a reader can pass its three keys straight to
`plan(board, piece, position)`. The text is also readable for a human. The
`piece` field stays the reachable orientation list that the engine uses, so a
reader never converts a catalog shape.

### D3. `Copy AI task` copies the three blocks and the task list

`demoFinalPosition(replay, view, cursor)` answers `undefined` when the selected
piece has no `nextStartOffset`. Otherwise it reads
`view.sessionAt(nextStartOffset - 1)` and answers:

```ts
interface DemoFinalPosition {
  readonly pieceId: number
  readonly pieceKey: PieceKey
  readonly angleStep: number
  readonly row: number
  readonly column: number
  readonly cells: readonly BoardPosition[]
}
```

`pieceId` and `pieceKey` come from the active piece key and `PIECES_BY_KEY`.
`angleStep` is `angle / 90`. `row` and `column` are the rotation point origin.
`cells` are the occupied board cells from `getActiveCells` in
`apps/pentix-web/src/engine/projection.ts`. Example for the one-cell `1Line`
piece at the bottom:

```json
{
  "pieceId": 0,
  "pieceKey": "1Line",
  "angleStep": 0,
  "row": 21,
  "column": 6,
  "cells": [{"row": 21, "column": 6}]
}
```

`buildAiTaskText(replay, view, cursor)` answers `undefined` when the final
position is absent. Otherwise it answers this text. The three code fences hold
the board JSON from D2, the `piece` and `position` JSON as one object, and the
final position JSON:

````text
1. Current board state:
```
<board JSON>
```

2. Starting piece position:
```
{"piece": <piece JSON>, "position": <position JSON>}
```

3. Final piece position:
```
<final position JSON>
```

Tasks:
1. Define if the final piece position is the best according to `docs/pentix-demo-engine-rule.md`. Don't look at the code in this step.
2. If not the best, investigate why and provide the fix.
3. If you think the algorithm can be improved, provide the reasons.
````

The two blocks before the final position are the complete `plan()` input. A
reader combines the board from block 1 with the piece and position from block 2.
The rule path is one constant in the module, so a moved document needs one
edit.

### D4. The overlay adds the two copy buttons under the replay controls

`PauseOverlay` shows a copy row below the replay control row under the same
gate: phase `demo-paused`, `isAdmin` `true`, and a present replay record. The
row holds two buttons with the visible texts `Copy state` and `Copy AI task`.
Their accessible names equal their visible texts. Their titles equal the visible
text when enabled, and the disabled title names the cause.

- `Copy state` is enabled for every selected piece and copies
  `buildCopyStateText`.
- `Copy AI task` is enabled when `buildAiTaskText` returns text and is disabled
  otherwise. The title names the cause: `The piece has not locked yet.`
- A click calls `navigator.clipboard.writeText(text)`. A missing clipboard API
  or a rejected write leaves the clipboard unchanged and changes no game state.
- The cursor, the live session, and the replay record stay as they are.

No new feedback line, toast, or status text is added. The text is already in the
clipboard after a successful write.

### D5. One pure copy module owns the selection and the texts

`apps/pentix-web/src/engine/demoCopy.ts` exports `selectedDemoPiece`,
`demoPlanInput`, `demoFinalPosition`, `buildCopyStateText`, and
`buildAiTaskText`, plus the `DemoFinalPosition` type. It imports the replay view
type, `createDemoEngineInput`, `getActiveCells`, and catalog lookups. It uses no
React value, so the web tests cover every format without a DOM.

The JSON row formatter is one helper: `board` rows and orientation lists join
with one line per row, and `JSON.parse` reads the result back.

### D6. Rejected alternatives

- Copy only an ASCII board: a reader has to rebuild the numeric board and the
  piece orientation list before calling `plan()`. The JSON object feeds
  `plan()` directly.
- Read the final placement from the compact piece history: the replay view
  already gives the state before the locking tick. One source avoids aligning
  two records after a swap.
- Use the active piece at the cursor as the starting position? A cursor after
  `L` or a tick would copy a moved piece, not the `plan()` call input. The
  piece start state is the one that the demo engine planned from.

### D7. Copy flow

```mermaid
sequenceDiagram
    participant U as Admin
    participant O as PauseOverlay
    participant C as demoCopy
    participant B as Clipboard
    U->>O: click Copy AI task
    O->>C: buildAiTaskText(replay, view, cursor)
    C->>C: selected piece block and final state
    C-->>O: task text or undefined
    O->>B: navigator.clipboard.writeText(text)
```

## Risks / Trade-offs

- [The selected piece is still active] -> `Copy AI task` is disabled. Press
  `<<` to reach the previous locked piece start.
- [The cursor sits at a new piece start] -> that new piece is selected, and its
  final position is absent. Press `<<` to move to the previous piece start.
- [The clipboard write is refused] -> the clipboard keeps its old text and the
  game state changes in no way.
- [A board swap sets a new baseline] -> the selection starts at that baseline
  and never points at an earlier main demo piece.
- [The rule document path moves] -> one constant in `demoCopy.ts` names it.

## Migration Plan

1. No data migration. The copy texts come from page memory only.
2. Deploy the web build. `pentix-core` and the server need no change.
3. Rollback reverts the commit and rebuilds. No stored value and no browser
   storage key names the copy texts.
4. Run `npm run test` and `npm run lint`. Run the STE linter on the changed
   specs and documents.

