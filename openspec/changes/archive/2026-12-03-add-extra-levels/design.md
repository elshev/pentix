## Context

A session level is one integer in `packages/pentix-core/src/session.ts`. The
bounds are `MIN_GAME_LEVEL` `0` and `MAX_GAME_LEVEL` `9`. A new session opens at
level `1`, and the client writes its chosen starting level through
`withSessionLevel`. `settle` in `packages/pentix-core/src/session-engine.ts`
locks a piece, adds one to `statistics.blocks`, and raises `level` by one when
`blocks` is a multiple of `30`, never above `9`. The client turns a level into a
tick interval through `getTickInterval` in
`apps/pentix-web/src/engine/gameLoop.ts`, which answers
`max(100, 1000 − 100 × level)` milliseconds. The controls in
`apps/pentix-web/src/games/pentix/Controls.tsx` build ten level buttons from the
two bounds, and `changeLevel` in `gameReducer.ts` refuses a level at or below a
live player level.

A piece id enters the game sequence through
`createPieceSelector(game.availablePieceIds, selectPieceId)`, which
`ensurePentixGamePieceAtIndex` and `advanceSpawn` call. The selector picks at
random from the game's available set, or it validates the id that a caller's
selector answers. `PentixGame.availablePieceIds` therefore decides the draw for
the whole game, and a session cannot narrow it today.

## Goals / Non-Goals

**Goals:**

- Add extra levels `1`, `2`, and `3` after level `9`, keyed to `500`, `1000`, and
  `1500` locked pieces.
- Remove the one-mino, two-mino, and three-mino pieces from the draw as the extra
  levels rise.
- Show an extra level as `9.1`, `9.2`, or `9.3`.
- Keep every payload, storage row, and log unchanged, so the change needs no
  migration and no API version bump.
- Keep the extra level out of the reach of a player who picks a level.

**Non-Goals:**

- No tick interval below `100` ms. The extra level changes the piece set alone.
- No score multiplier above `9`.
- No new session statistics field, storage column, API field, or log field.
- No new button or hotkey that raises the level to an extra level.
- No change to the `openingLevel` range of `POST /v1/session-imports`, which
  stays `1` to `10`.
- No change to a demo engine's planning rules.

## Decisions

### 1. The extra level is a function of `statistics.blocks`

`session.ts` gains `EXTRA_LEVEL_BLOCK_COUNTS` (`[500, 1000, 1500]`),
`MAX_EXTRA_LEVEL` (`3`), and `extraLevelForBlockCount(blocks)`. The rule counts
the thresholds that `blocks` reaches and stops at `3`. One export holds the whole
rule, so the engine, the client, and a test read the same values.

Alternative: store `statistics.extraLevel`. Rejected. The value follows from
`blocks` alone, so a stored copy can disagree with it. The session snapshot, the
session log, the SQLite row, and four API schemas would each gain a field for
derived data.

Alternative: write the level as `9.1`. Rejected. `GameSessionStatisticsSchema`
and `HighScoreDetailStatisticsSchema` both require an integer `level`, the
compact session row stores an integer, and `getTickInterval` truncates. A
fraction would force a schema change for no gain.

Level `9` is certain at `500` locked pieces: the level starts at `0` or higher and
rises by one every `30` pieces, so `blocks` `500` answers level `min(0 + 16, 9)`
at the worst case. An extra level therefore always meets level `9`.

### 2. The piece rule compares the mino count with the extra level

`catalog.ts` gains `drawablePieceIdsForExtraLevel(extraLevel)`, which answers the
ids of the catalog pieces whose `offsets.length` is greater than `extraLevel`.
Extra level `1` drops `1Line`, extra level `2` drops `1Line` and `2Line`, and
extra level `3` drops `1Line`, `2Line`, `3Line`, and `3Corner`. That is the
requested piece set with one arithmetic rule, and it needs no per-level table.

`session.ts` gains `allowedPieceIdsForBlockCount(blockCount)`, which joins the
extra level rule and the piece rule in one answer. `settle` and
`advancePentixGameSession` both call it, so the two spawn paths never compose the
rule twice.

### 3. The engine narrows the draw, not the game

`advanceSpawn` and `ensurePentixGamePieceAtIndex` gain one optional
`allowedPieceIds` parameter. `createPieceSelector` draws at random from the
intersection of the game's available set and that parameter. It keeps the
existing refusal of an id outside the game's available set.

`settle` answers the allowed ids from the next `blocks` value and passes them to
`spawn`. The piece set that the engine draws from then follows the level. No
change touches `PentixGame` or the game row of the storage.

Alternative: narrow `game.availablePieceIds`. Rejected. The field describes the
game, and the compact game row stores it. `mergePentixGame` discards an edited
copy whenever the other game holds a longer piece list.

### 4. A forbidden pick answers the first allowed id

A caller's selector can answer an id that the extra level forbids. That happens
with a pinned test selector, and it can happen with the selector of a demo run.
The engine then answers the first allowed id of the game's available set. For the
full catalog that id is `2Line` at extra level `1` and `4Line` at extra level `3`.
The engine fixes that answer, so a test states it and a replay stays
deterministic.

Alternative: throw. Rejected. A demo run that reaches `500` pieces would stop with
an error, and `POST /v1/demo-runs` would answer `500` for a legal game.

Alternative: draw again at random. Rejected. The draw would become a hidden
retry loop, and a pinned selector would make it unbounded.

### 5. The label is one core rule

`session.ts` gains `formatLevelLabel(level, extraLevel)`, which answers
`` `${level}.${extraLevel}` `` above extra level `0` and `` `${level}` `` at
extra level `0`. `apps/pentix-web/src/engine/levelReadout.ts` adds the word
`Level` through `levelReadout(level, extraLevel)`, so the readout text has one
owner and a test reads it without a renderer. `Controls.tsx` renders one span
with that text. The ten level buttons keep their labels and their bounds.

The readout is the first grid item of `.controls__levels` and spans every column,
so the button row below it keeps its ten equal columns. `App.css` carries one rule
for the span.

### 6. Crossing a threshold during a settle

```mermaid
sequenceDiagram
  participant Client
  participant Engine as gameSessionEngine
  participant Session as session.ts
  participant Game as game.ts

  Client->>Engine: tick(session, game, selectPieceId)
  Engine->>Engine: lock the active piece
  Engine->>Session: allowedPieceIdsForBlockCount(blocks + 1)
  Session-->>Engine: every piece above extra level 1
  Engine->>Session: advanceSpawn(game, session, selectPieceId, allowed)
  Session->>Game: ensurePentixGamePieceAtIndex(game, index, selectPieceId, allowed)
  Game->>Game: draw from allowed, or answer the first allowed id
  Game-->>Session: extended game
  Session-->>Engine: active key, next key, next index
  Engine-->>Client: session with the new blocks, the level, and the spawn
  Client->>Client: render Level 9.1
```

### 7. Replay needs no new rule

`replayPentixGameSession` and `applySessionAction` feed recorded codes to the
engine. The sequence comes from the stored piece ids, so a draw happens only past
the end of that list. The extra level changes which id a draw answers, and it never
refuses a piece that is already in the sequence. An imported log therefore replays
to the recorded board, score, and piece count.

## Risks / Trade-offs

- **A small piece still falls after the threshold.** The preview and the active
  piece were drawn before the extra level started, so each can be a one-mino or a
  two-mino piece. The readout shows the threshold at once, while the piece that is
  already in play finishes its fall. The `gameplay-mechanics` spec states the rule
  and covers it with a scenario. Mitigation: the change rejects a redraw rule,
  because it would rewrite a piece that the player already sees.
- **A pinned selector changes its answer at a threshold.** A caller that always
  answers `0` receives `2Line` at extra level `1`, so the piece mix of a long demo
  run differs from the previous build. Replay does not change, because a log
  carries its ids. Mitigation: the fallback is one documented rule, and a scenario
  states the exact answer.
- **An extra level adds no score rate.** A player at `9.3` scores at the level `9`
  multiplier, so the score per piece stops growing while the pieces get harder.
  That is the requested behaviour. Mitigation: none, and the spec states it.
- **`openingLevel` accepts `10`.** The import schema allows an integer to `10`
  while the engine caps the level at `9`. A session imported at `10` shows `10`,
  and it takes its extra level from the locked-piece count, so the readout can
  show `10.1` or above. Mitigation: none in this change. The behaviour exists
  today, and the fix belongs to the import contract.
- **The statistics call the threshold value `blocks`.** A reader of the UI calls
  the value `Pieces`. Mitigation: the label helper and the spec state that the
  locked-piece count is `statistics.blocks`.

## Migration Plan

1. Ship `pentix-core` and `pentix-web` together, because the client imports the
   new label rule. A client built before the change keeps its ten buttons and
   shows no extra level.
2. Ship the server whenever it is convenient. It compiles against the wider
   selector signature with no call-site edit, and it stores no new value.
3. Run `npm run build`, `npm run lint`, and the three test files.
4. Roll back by reverting the commit. No stored value holds an extra level, so no
   conversion runs.

## Open Questions

- Should `openingLevel` of `POST /v1/session-imports` drop to `1` to `9`? The
  answer needs a decision on an existing contract, so this change leaves it.
- Should an extra level end a demo session earlier to keep a run short? The demo
  runs keep their current end, which is game over.
