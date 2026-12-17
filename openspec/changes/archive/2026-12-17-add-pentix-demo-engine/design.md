# Design — add-pentix-demo-engine

## Context

`packages/pentix-core/src/demo-engines/` holds one module per engine. `demo-engines/index.ts` registers them in catalog order. The catalog holds fifteen engines. `delphi5` keeps the classic heuristic. `random` picks a reachable placement. Thirteen modules wrap plans authored from `docs/demo-engine-task.md`.

The main board opens on `delphi5`. `MAIN_DEMO_ENGINE_ID` in the browser client and `DEFAULT_DEMO_ENGINE_ID` in the shared core both name it. The rail excludes `delphi5` and `random`. This change gives the main board to `pentix` and a rail slot to `delphi5`.

The maintainer defined a new placement rule. It groups candidates into seven branches. It ranks them by gap count, cleared lines, piece density, piece position, hole stack, and cleared-row height. The rule has no implementation today.

Constraints:

- `DemoEngineId` matches `/^[a-z0-9]+(?:-[a-z0-9]+)*$/`. The module name is `<engine-id>-demo-engine.ts`.
- The engine is a pure planner. It has no I/O, no timers, and no input mutation.
- Catalog order decides rail order. The first four providers decide the default rail selection.
- Tests run under `node --test` with the helpers in `tests/pentix-core.test.mjs`.

## Goals / Non-Goals

**Goals:**

- Add one hand-written engine, `pentix`, that implements the branch rule.
- Keep the engine pure and free of a new dependency.
- Make the state graph and every metric explicit, so a test can score one placement.
- Show each placement decision with an ASCII picture where practical.
- Make `pentix` the main engine and the registry default. Put `delphi5` on the rail.
- Keep every other engine and the server demo runs unchanged.

**Non-Goals:**

- Re-tuning the existing engines.
- Adding a lookahead, a piece sequence, or a second planning call.
- Changing the browser client beyond the main-engine constant and rail expectations.
- Changing storage, the HTTP schema, or the player game.

## Decisions

### D1 — A state graph finds every final placement

The engine searches a graph of action-slot states. A state is `(row, column, orientationIndex)`. The row and column are the rotation point. The orientation index points into `piece`. The start state is the received position and index `0`.

The engine expands a state with `L`, `R`, `C`, and `A`. It applies an action when every cell fits and no settled cell blocks it. It then applies one gravity tick. That tick matches the driver rhythm Action then Tick. The next state joins the graph only when the tick moves the piece down.

A tick that would lock the piece adds no state. A log that ends at that action cannot append `H`. The contract ends a log at `H` or at one action after `H`. A placement that only that action reaches has no legal log, so it is not a candidate.

Every state produces hard-drop candidates. `H` alone drops to the lowest row of the state's column and orientation. `H` then one action drops first and applies `L`, `R`, `C`, or `A` when every cell fits. Gravity settles that placement. Candidate cells are the settled cells.

The log is the parent action chain, then `H`, then the optional action. Parent pointers rebuild the chain, and the driver supplies the ticks. A duplicate by occupied cell set drops, unless an `H`-ending log replaces a log with a trailing action.

The graph holds at most `22 × 12 × 4 = 1056` states. Each state adds at most five candidates. Each candidate costs one `O(width × height)` scoring pass.

A rotation uses an in-place fit check. The contract exposes no wall-kick rule, so a rotation that needs a kick adds no state.


### D2 — Seven metrics score the board after the line clears

The engine copies the board and writes the candidate cells. It removes every full row with the game's shift. It maps each candidate cell to its post-removal row. A cell in a removed row is gone. The metrics read the resulting board.

| Metric | Meaning | Direction |
| --- | --- | --- |
| `clearedLineCount` | Number of removed full rows. | Higher wins |
| `holeCount` | Empty cells with at least one occupied cell above in the same column. | Lower wins |
| `newHoleCount` | `holeCount(result)` minus `holeCount(input)`. It can be negative. | Lower wins |
| `deepWellCellCount` | Empty cells with minos or walls on both sides, no mino directly above, and at least two well cells directly above in the column. | Lower wins |
| `gapCount` | `holeCount + deepWellCellCount`. A cell that is both adds `2`. | Lower wins |
| `newGapCount` | `gapCount(result)` minus `gapCount(input)`. It can be negative. | Lower wins |
| `holeStackCount` | For every hole, the count of occupied cells above it in its column, summed. | Lower wins |
| `pieceDensityCount` | Each surviving candidate cell adds its orthogonal non-empty neighbours. Each removed candidate cell adds `4`. A border neighbour counts as non-empty. | Higher wins |
| `pieceTopRow` | Smallest row among surviving candidate cells. It is `-1` when none survive. | Higher wins |
| `pieceBottomRow` | Largest row among surviving candidate cells. It is `-1` when none survive. | Higher wins |
| `clearedTopRow` | Smallest removed row before the removal. It is `height` when no row is removed. | Lower wins |

`pieceTopRow` reads the piece, not the board. A tall column cannot pin it. The rule's "lowest piece position" compares `pieceTopRow` first, then `pieceBottomRow`. Both are high wins. A cleared candidate reaches `4 × minoCount` in `pieceDensityCount`. Its `-1` values only matter when density also ties.

A well cell has an occupied or wall neighbour on each side and no mino directly above it. A deep well cell is a well cell with two consecutive well cells directly above. A board wall counts as an occupied neighbour. The gap count adds `holeCount` and `deepWellCellCount`. A cell can be both, and then it adds `2`.

`clearedTopRow` prefers the topmost clear. The line-clear score is `lineIndex × (10 + height − row) × level`. A higher row earns more points for the same line index. The tiebreak follows the score.

The metrics live in `packages/pentix-core/src/pentix-demo-engine-metrics.ts`. The package index does not re-export this module. Tests reach it through `#pentix/core-internal`, so one placement or one comparator is testable without widening the public contract.


### D3 — Seven selection branches run in order

The highest-ranked branch with a candidate decides the placement. Lower branches do not run. Inside the branch, an ordered comparator chain ranks the candidates. A full tie picks one candidate at random. `withFixedRandom` pins the random source in tests.

**Branch 1 — a gap decrease.** The predicate is `newGapCount < 0`. The chain is `gapCount` low, lines high, density high, `pieceLowestPosition` (lowest wins), hole stack low, then `clearedTopRow` low.

**Branch 2 — a large clear.** This branch runs only when branch 1 is empty. The predicate is `clearedLineCount > 0` and `clearedLineCount >= minoCount - 2`. The chain is lines high, `gapCount` low, density high, position (lowest wins), hole stack low, then `clearedTopRow` low.

**Branch 3 — a gap-neutral clear.** This branch runs only when branches 1 and 2 are empty. The predicate is `clearedLineCount > 0` and `newGapCount <= 0`. Branch 1 took every decrease, so `newGapCount` is `0`. The chain is lines high, density high, position (lowest wins), hole stack low, then `clearedTopRow` low.

**Branch 4 — a hole-neutral clear.** This branch runs only when branches 1, 2, and 3 are empty. The predicate is `clearedLineCount > 0` and `newHoleCount <= 0`. The chain is lines high, `gapCount` low, density high, position (lowest wins), hole stack low, then `clearedTopRow` low.

**Branch 5 — a gap-neutral placement.** This branch runs only when branches 1, 2, 3, and 4 are empty. The predicate is `newGapCount <= 0`. It holds no line clear. The chain is `holeCount` low, position (lowest wins), density high, then hole stack low.

**Branch 6 — a hole-neutral placement.** This branch runs only when branch 5 is empty. The predicate is `newHoleCount <= 0`. The chain is `gapCount` low, density high, position (lowest wins), then hole stack low.

**Branch 7 — every remaining candidate.** The predicate is `newHoleCount > 0`. The chain is `holeCount` low, `gapCount` low, density high, position (lowest wins), then hole stack low.

`pieceLowestPosition` compares `pieceTopRow` high, then `pieceBottomRow` high.

| Branch | Predicate | Comparator chain |
| --- | --- | --- |
| 1 | `newGapCount < 0` | `gapCount` low, lines high, density high, position, hole stack low, `clearedTopRow` low |
| 2 | `clearedLineCount > 0` and `>= minoCount - 2` | lines high, `gapCount` low, density high, position, hole stack low, `clearedTopRow` low |
| 3 | `clearedLineCount > 0` and `newGapCount <= 0`, with no earlier candidate | lines high, density high, position, hole stack low, `clearedTopRow` low |
| 4 | `clearedLineCount > 0` and `newHoleCount <= 0`, with no earlier candidate | lines high, `gapCount` low, density high, position, hole stack low, `clearedTopRow` low |
| 5 | `newGapCount <= 0`, with no earlier candidate | `holeCount` low, position, density high, hole stack low |
| 6 | `newHoleCount <= 0`, with no earlier candidate | `gapCount` low, density high, position, hole stack low |
| 7 | `newHoleCount > 0` | `holeCount` low, `gapCount` low, density high, position, hole stack low |


### D4 — One module, one catalog line, one public export

`packages/pentix-core/src/demo-engines/pentix-demo-engine.ts` exports `id` `pentix`, `name` `Pentix`, `provider` `Pentix`, a one-sentence `description`, and `plan`.

The description is: "Scores every reachable placement after the line clears and picks the best by gap count, cleared lines, piece density, piece position, hole stack, and cleared-row height."

`demo-engines/index.ts` imports the module and names the constant `pentixDemoEngine`. It appends the engine to `builtInDemoEngines` after `qwen4MaxXhighDemoEngine`. The catalog holds sixteen engines. `packages/pentix-core/src/index.ts` adds the named export.

Registration order puts `pentix` last. The available set holds every engine except `pentix` and `random`. It starts with `delphi5`, then the thirteen authored engines. The default rail selection keeps the first engine of each provider. Its four ids are `delphi5`, `claude-opus-5-5-extra`, `deepseek-v4-flash-1107-max`, and `glm-5-3-flash-extra`.

### D5 — ASCII fixtures drive the tests

`tests/pentix-core.test.mjs` gains `boardFromAscii`. `#` is occupied and `.` is free. Rows stay top-down.

Each placement test names the expected landing, the expected log, and the picture. The smallest board that separates the candidates is enough. Metric tests use `#pentix/core-internal` to score one placement and compare one chain directly.

Tests cover:

1. The gap-decrease, large-clear, gap-neutral, and hole-neutral branches.
2. The gap-neutral placement and last branches.
3. `pieceLowestPosition` with equal `pieceTopRow`.
4. Density, hole stack, and cleared-row tiebreaks.
5. A full random tie.
6. Well cells, deep well cells, covered wells, and double-counted gaps.
7. Catalog order, default engine, module name, and rail exclusion.
8. A pocket side-step.
9. Log legality, input immutability, the empty board, and the blocked board.

### D6 — `pentix` becomes the main engine and `delphi5` joins the rail

`DEFAULT_DEMO_ENGINE_ID` becomes `pentix`. `getDemoEngine()` answers `pentix`. `MAIN_DEMO_ENGINE_ID` also becomes `pentix`. One default serves the core and the browser client.

`NON_SELECTABLE_ENGINE_IDS` becomes `['pentix', 'random']`. The available set starts with `delphi5`. `isSelectableDemoEngineId('delphi5')` is true. `isSelectableDemoEngineId('pentix')` is false. The server schema reads the same helper, so it accepts `delphi5` and rejects `pentix`.

The default rail becomes `delphi5`, `claude-opus-5-5-extra`, `deepseek-v4-flash-1107-max`, and `glm-5-3-flash-extra`. `normalizeDemoEngineIds` drops `pentix` and keeps `delphi5`. The read path normalizes every stored value, so no migration is needed.

A double-click on a `delphi5` rail board moves that session to the main board. Later board sets keep that engine. `pentix` never joins the rail.

### D7 — The last-tick action admits a rotation

The contract renames `DemoLastTickMove` to `DemoLastTickAction`. It widens the type from `L | R` to `L | R | C | A`. `isDemoLastTickAction` accepts the four codes. `toDemoActionLog` keeps at most one of them after the first `H` and drops the rest. `actionsToward` accepts the type and names its parameter `lastTickAction`.

The driver already applies the code after `H` before the locking tick. No timer, reducer, or playback change is needed. `planDemoLastTickMove` keeps its name and returns `L` or `R`, because the classic heuristic only side-steps.

The spec deltas allow one `C` or `A` after `H` in the base contract, the drop-before-side-step rule, the adapter, the demo-mode rhythm, and the demo-board auto-play rule. Adapter tests add `HC` and `HCA`. `RHHLC` still normalizes to `RHL`.


## Risks / Trade-offs

- **Branch 3 holds no candidate for a one-mino or two-mino piece** → accepted. Branch 2 already holds every clearing candidate there. Branch 3 still serves a four-mino piece with one clean clear when the gap is unchanged.
- **`pieceTopRow` is `-1` when every candidate cell clears** → density compares first and often decides. The `-1` value loses the later tiebreak.
- **The last-tick set widens and its type is renamed** → the type, predicate, adapter, specs, and adapter tests change together.
- **The graph holds up to `1056` states** → each state adds at most five candidates. One plan stays cheap and runs once per spawned piece.
- **Graph edges must match the driver rhythm** → every edge applies Action then Tick. A replay fixture verifies the final cells.
- **A rotation that needs a wall kick adds no state** → the contract exposes no kick rule. The engine omits those placements.
- **A placement reached only by an action that locks has no `H`-ending log** → the graph omits it, because the contract requires an `H` ending.
- **Two paths can reach the same cells** → an `H`-ending log replaces a trailing-action log. Otherwise the first candidate stays.
- **The random fallback is non-deterministic** → it runs only after every comparator ties. `withFixedRandom` covers the test.
- **A new catalog entry changes the rail** → `delphi5` joins and `minimax-m3-1-flash-extra` leaves the default four. Tests derive ids from `defaultDemoEngineIds()`.
- **A stored `game.demoEngines` may name `pentix` or omit `delphi5`** → normalization drops `pentix` and keeps `delphi5`. No migration runs.
- **The main-engine change touches core and browser** → both constants change in one commit. Core, web, and server tests assert the same id.

## Migration Plan

Code-only. No schema or stored-state change. Merge the change, rebuild `pentix-core`, and reload the page. The registry rebuilds at startup. `pentix` becomes the main engine and `delphi5` joins the rail. A stored `game.demoEngines` value is normalized on read.

Rollback is `git revert`. Removing the module, catalog entry, named export, two default-engine edits, and test changes restores the fifteen-engine catalog. No data cleanup is needed.

## Open Questions

- Branch 3 still holds no candidate for small pieces. Should a later rule drop the branch for them?
- Should the engine plan a second last-tick action when the first one is blocked? The rule allows exactly one.

