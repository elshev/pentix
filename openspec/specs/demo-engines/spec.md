# demo-engines Specification

## Purpose

Define the demo-engine contract in `pentix-core`, the registry that resolves engines by id, and the built-in `delphi5` and `random` planners the browser's attract demo selects between.
## Requirements
### Requirement: The shared core exposes a demo-engine contract

`pentix-core` SHALL define a demo engine as a named planning strategy with a stable `id`, a human-readable `name`, a non-empty one-sentence `description`, and exactly one operation, `plan(board, piece, position)`. That operation SHALL return a `DemoActionLog` for the active piece. `board` SHALL be the visible board as rows of `0` (free) and `1` (occupied). `piece` SHALL be the active piece's reachable orientations, each a list of cells relative to the rotation point. The current orientation comes first, and each `C` selects the next. `position` SHALL be the rotation point on the board. A `DemoActionLog` SHALL be a string of demo action codes from the shared alphabet: `L` (move left), `R` (move right), `C` (rotate clockwise), `A` (rotate anticlockwise), and `H` (hard drop). The log SHALL NOT contain `T` (tick): ticks belong to the demo driver, which applies Action then Tick. The alphabet SHALL be the session action vocabulary without `T`, defined once in the shared core rather than declared again. An empty log SHALL mean the engine has no actions for that piece. A log SHALL be permitted to carry exactly one code after its `H`. That code SHALL be the piece's last-tick action, one of `L`, `R`, `C`, or `A`. The driver SHALL apply it after the hard drop and before that interval's gravity tick. The piece can then move one column, or rotate, into a placement a straight drop cannot reach. A log SHALL NOT carry more than one last-tick action. It SHALL NOT carry a second `H` after the drop. A log SHALL also be permitted to end with one final `L`, `R`, `C`, or `A` when the following tick locks the piece. An engine that plans no hard drop action SHALL end its log with one such final action or with the empty log. An engine that plans a hard drop and no last-tick action SHALL end its log with `H`. The destination the classic planner returns SHALL carry the last-tick action (`L`, `R`, or none). The shared toolkit SHALL let an engine emit it with one call, `actionsToward(orientation, position, column, lastTickAction)`. An engine SHALL plan only. It SHALL NOT mutate the board, piece, or position, advance gravity, or move or rotate the active piece itself. It SHALL NOT lock a piece, side-step a piece itself, score, or detect game over. The three inputs SHALL be unchanged when the call returns.

#### Scenario: An engine plans an action log for the active piece

- **GIVEN** a registered engine, a board, the active piece's orientations, and its rotation point, with a reachable placement
- **WHEN** the demo calls the engine's `plan` with those three values
- **THEN** it returns a string made only of `L`, `R`, `C`, `A`, and `H`
- **AND** the three inputs are unchanged

#### Scenario: An engine with nothing to plan returns an empty log

- **GIVEN** a registered engine and a board on which the active piece has no reachable placement, or a strategy with no action for this piece
- **WHEN** the demo calls the engine's `plan`
- **THEN** it returns an empty string
- **AND** the demo lets the piece fall under gravity

#### Scenario: Ticks never appear in an engine log

- **GIVEN** any registered engine and any valid board, piece, and position
- **WHEN** the engine's `plan` returns
- **THEN** the returned log contains no `T`
- **AND** the driver, not the engine, advances gravity

#### Scenario: A log plans its last-tick action after the drop

- **GIVEN** a board on which the best placement is reachable only by dropping in a neighbouring column and acting on the last tick
- **WHEN** the engine's `plan` returns
- **THEN** the log ends with `H` followed by exactly one `L`, `R`, `C`, or `A` code
- **AND** that code reaches the settlement placement
- **AND** the log carries no second drop after `H`

#### Scenario: A log without a side-step ends with the drop

- **GIVEN** a board on which the best placement is reachable by a straight drop
- **WHEN** the engine's `plan` returns
- **THEN** the last code of the log is `H`
- **AND** no code follows it

#### Scenario: The toolkit expresses the last-tick action in one call

- **GIVEN** an orientation index, a rotation point, a target column, and a last-tick action of `R`
- **WHEN** the engine builds its log with `actionsToward(orientation, position, column, 'R')`
- **THEN** the result is the rotations, the lateral moves, `H`, and a trailing `R`
- **AND** omitting the last-tick action produces the same log without the trailing code

#### Scenario: An engine identifies itself

- **GIVEN** a registered engine
- **WHEN** a consumer reads the engine
- **THEN** it exposes a stable `id`, a display `name`, and a non-empty `description`
- **AND** `plan(board, piece, position)` is the only operation it exposes for requesting actions

### Requirement: A demo engine registry resolves engines by id

`pentix-core` SHALL provide a demo engine registry. The registry SHALL register engines under their `id` and resolve a registered engine by id. It SHALL list the registered engines in registration order. It SHALL also summarize them as `{ id, name, description, provider }` for consumers that render engines but never plan with them. Registration SHALL reject an engine whose `id` is not a non-empty lowercase kebab-case token. It SHALL reject an engine whose `name`, `description`, or `provider` is empty. It SHALL reject an engine whose `plan` is not a function. Every rejection SHALL raise an error that names the engine or the offending member. The registry SHALL reject a duplicate id and SHALL reject an unknown id with an error that names the id. The engine contract, the action alphabet, the registry, the default engine id, and every built-in engine SHALL be exported from the `pentix-core` public API. The default engine id SHALL be `pentix`.

#### Scenario: A registered engine is resolved by id

- **GIVEN** the registry contains an engine with id `delphi5`
- **WHEN** the client resolves `delphi5`
- **THEN** it receives the `delphi5` engine
- **AND** that engine exposes the display name `Delphi 5`

#### Scenario: An unknown id is rejected

- **GIVEN** no engine is registered under the id `missing`
- **WHEN** the client resolves `missing`
- **THEN** the registry raises an error that names `missing`
- **AND** the client does not fall back to another engine

#### Scenario: A duplicate id is rejected

- **GIVEN** an engine is already registered under an id
- **WHEN** another engine with the same id is registered
- **THEN** the registry raises an error
- **AND** the previously registered engine remains the one resolved for that id

#### Scenario: An engine without the required shape is rejected

- **GIVEN** a candidate engine whose id is not lowercase kebab-case, whose name, description, or provider is empty, or whose `plan` is not a function
- **WHEN** the client registers that candidate
- **THEN** the registry raises an error naming the candidate or the offending member
- **AND** the registry keeps the engines it already accepted

#### Scenario: The registered engines can be listed

- **GIVEN** the registry has loaded its built-in engines
- **WHEN** the client lists the registered engines
- **THEN** the list contains `delphi5` and `random`
- **AND** the list preserves registration order

#### Scenario: The registered engines can be summarized for the UI

- **GIVEN** the registry has loaded its built-in engines
- **WHEN** the client asks for engine summaries
- **THEN** it receives one `{ id, name, description, provider }` entry per registered engine, in registration order
- **AND** every entry has a non-empty `description`
- **AND** every entry has a non-empty `provider`
- **AND** a summary exposes no planner

#### Scenario: The default engine is the Pentix engine

- **WHEN** the client resolves the default demo engine
- **THEN** it receives the engine with id `pentix`

### Requirement: The `delphi5` engine preserves the classic heuristic

`pentix-core` SHALL register the existing Delphi `CalcDemoDest` planner as the demo engine with id `delphi5`, display name `Delphi 5`, and a non-empty description. Its `plan` operation SHALL return the action log that steers the piece to the destination the ported `CalcDemoDest` heuristic chooses. That heuristic picks the destination from the same board, reachable orientations, and rotation point. The log carries the rotations that reach the chosen orientation, the lateral moves that reach the destination column, then `H`. That heuristic also scores the placements one column left and right of a resting placement. It steers to the column the winning placement starts from. When such a side-step reaches the winning placement, `plan` SHALL append the classic **last-tick action**. That move is `L` or `R`, the direction from the drop column to the winning placement's column. When no such side-step reaches it, `plan` SHALL end at `H`. When the heuristic finds no placement, its `plan` SHALL return an empty log. `plan` SHALL run the heuristic on the `0`/`1` board it receives, without building another board representation, and SHALL NOT mutate its inputs.

#### Scenario: The engine steers toward the classic destination

- **GIVEN** a board with a placeable piece and a destination chosen by the classic heuristic
- **WHEN** the `delphi5` engine plans
- **THEN** its log's rotations and moves target that destination's orientation and column
- **AND** the log contains `H`
- **AND** the log contains no `T`

#### Scenario: The engine plans nothing when the classic planner finds no placement

- **GIVEN** a board on which the piece cannot be placed anywhere
- **WHEN** the `delphi5` engine plans
- **THEN** it returns an empty log

#### Scenario: A straight drop ends at the hard drop

- **GIVEN** a board on which the classic destination is reached by a straight drop
- **WHEN** the `delphi5` engine plans
- **THEN** its log ends with `H`
- **AND** it does not side-step after the drop

#### Scenario: The engine side-steps under a mino on the row before last

- **GIVEN** a board of `12` columns and `22` rows whose only settled cell is one mino at row `20` in column `c`
- **WHEN** the `delphi5` engine plans the single-cell piece from the top of the board
- **THEN** its log ends with `H` and then `L` or `R`, pointing from the neighbouring drop column toward column `c`
- **AND** replaying that log as Action then Tick settles the piece in column `c` on row `21`, directly under the settled mino
- **AND** the settled mino is still at row `20` in column `c` and the piece stays in that pocket

### Requirement: The temporary `random` engine plans random reachable destinations

`pentix-core` SHALL register a demonstration engine with id `random`, display name `Random`, and a non-empty description. Its `plan` operation SHALL choose uniformly at random one rotation and origin column pair. At that pair the piece can be placed and dropped from above the board. The operation SHALL return the action log that steers the piece there: rotations to the chosen angle, lateral moves to the chosen column, then `H`. It SHALL return an empty log when no such pair exists. The engine SHALL be removable on its own. Deleting its module and its catalog entry SHALL leave the contract, the alphabet, the registry, the toolkit, and the remaining engines working.

#### Scenario: The random engine returns a log for a reachable destination

- **GIVEN** a board on which the piece can be dropped in several rotation and column pairs
- **WHEN** the `random` engine plans
- **THEN** the returned log targets one of those reachable pairs
- **AND** it contains only `L`, `R`, `C`, `A`, and `H`

#### Scenario: The random engine's choice follows its random source

- **GIVEN** a session with more than one reachable angle and column pair
- **WHEN** the `random` engine plans with `Math.random` returning `0` and then a value close to `1`
- **THEN** the two logs target different reachable pairs

#### Scenario: The random engine plans nothing when blocked

- **GIVEN** a board on which the piece cannot be placed anywhere
- **WHEN** the `random` engine plans
- **THEN** it returns an empty log

### Requirement: Every demo engine is one module with the same four exports

Every demo engine SHALL live in its own TypeScript module under `packages/pentix-core/src/demo-engines/`, named `<engine-id>-demo-engine.ts`. That module SHALL export exactly the engine's `id`, `name`, `description`, `provider`, and `plan` function, typed by the demo-engine contract. Every engine therefore accepts the same three parameters (`board`, `piece`, `position`) and returns the same result type (`DemoActionLog`). An AI-authored engine's `<engine-id>` SHALL encode its source run as `<vendor>-<version>[-<variant>]-<mode>` in lowercase kebab-case. It SHALL omit an absent segment rather than invent one. It SHALL exclude the bracketed reproduction note. The module's `id` SHALL equal that prefix. The repository SHALL supply each engine's `id`, `name`, `description`, and `provider`. The standalone authoring brief SHALL ask only for the `plan` function. An AI-authored engine's `plan` SHALL be the authored body passed through the shared authored-plan adapter, and the module SHALL NOT restate or re-tune that strategy. The catalog module `demo-engines/index.ts` SHALL import the engine modules and register them in a documented order. It SHALL be the only place a new engine has to be added. The built-in engines SHALL follow the same convention as authored engines. No engine SHALL be defined as an object literal inside the registry, the browser client, or the documentation. An engine module SHALL be a pure planner. It has no session mutation, no I/O, no timers, and no DOM or Node.js APIs. It has no ticks in its output. It imports nothing outside the demo-engine contract and the demo-engine toolkit.

#### Scenario: A new engine module needs no registry or UI change

- **GIVEN** a new engine module `packages/pentix-core/src/demo-engines/<engine-id>-demo-engine.ts` that exports `id`, `name`, `description`, `provider`, and `plan`
- **WHEN** the catalog registers that module
- **THEN** the registry resolves the engine by its `id`
- **AND** the board assigned to it asks `plan(board, piece, position)` for its action log
- **AND** no registry code and no browser-client code needed a new case for that engine

#### Scenario: Every engine has the same signature and result type

- **GIVEN** two registered engines with different strategies
- **WHEN** the demo calls each engine's `plan` with the same board, piece, and position
- **THEN** both accept those three arguments
- **AND** both return a `DemoActionLog`
- **AND** neither requires a session, a request discriminator, a second method, or a callback

#### Scenario: Engine modules follow the file naming convention

- **GIVEN** the demo-engine folder
- **WHEN** its modules are listed
- **THEN** each engine module is named `<engine-id>-demo-engine.ts`
- **AND** the built-in modules are `delphi5-demo-engine.ts`, `random-demo-engine.ts`, `claude-opus-5-5-extra-demo-engine.ts`, `claude-sonnet-5-5-extra-demo-engine.ts`, `deepseek-v4-flash-1107-max-demo-engine.ts`, `deepseek-v4-pro-max-demo-engine.ts`, `glm-5-3-flash-extra-demo-engine.ts`, `glm-5-3-max-demo-engine.ts`, `minimax-m3-1-flash-extra-demo-engine.ts`, `minimax-m4-xhigh-demo-engine.ts`, `chat-gpt-6-luna-extra-high-demo-engine.ts`, `gemini-4-argon-high-demo-engine.ts`, `kimi-k3-1-pro-max-demo-engine.ts`, `mimo-v2-6-pro-max-demo-engine.ts`, `qwen-4-max-xhigh-demo-engine.ts`, and `pentix-demo-engine.ts`
- **AND** no module is named `qwen-4-max-demo-engine.ts`
- **AND** every module's `id` equals its file-name prefix

#### Scenario: The built-in engines follow the module convention

- **GIVEN** every built-in engine, the two classic ones, the hand-written `pentix` engine, and the thirteen authored ones
- **WHEN** their modules are inspected
- **THEN** each exports `id`, `name`, `description`, `provider`, and `plan`
- **AND** each `description` is non-empty
- **AND** each `provider` is non-empty
- **AND** each `plan` returns only `L`, `R`, `C`, `A`, and `H` characters

#### Scenario: An AI-authored engine keeps its authored body

- **GIVEN** an authored plan function produced from the shared brief
- **WHEN** its engine module is inspected
- **THEN** the authored body is the module's only planning code
- **AND** the module exports `plan` as that body wrapped by the shared adapter
- **AND** the module does not import a strategy from another engine

#### Scenario: An incomplete engine module is rejected

- **GIVEN** a module that does not provide one of the five required exports
- **WHEN** the catalog attempts to register it
- **THEN** registration fails with an error naming the missing member
- **AND** the already-registered engines stay resolvable

### Requirement: AI-authored engines join the catalog under a self-describing id

`pentix-core` SHALL register the AI-authored planners produced from `docs/demo-engine-task.md` as built-in demo engines, after the existing `delphi5` and `random` engines, in this catalog order: `claude-opus-5-5-extra`, `claude-sonnet-5-5-extra`, `deepseek-v4-flash-1107-max`, `deepseek-v4-pro-max`, `glm-5-3-flash-extra`, `minimax-m3-1-flash-extra`, `chat-gpt-6-luna-extra-high`, `gemini-4-argon-high`, `glm-5-3-max`, `kimi-k3-1-pro-max`, `mimo-v2-6-pro-max`, `minimax-m4-xhigh`, and `qwen-4-max-xhigh`. The `qwen-4-max` module SHALL NOT be registered, because `qwen-4-max-xhigh` replaces it. The `GigaChat` answer SHALL NOT be registered, because it adds no strategy the other engines do not cover. The hand-written `pentix` engine SHALL follow the authored engines in the catalog. An AI-authored engine module SHALL be named `<engine-id>-demo-engine.ts`. `<engine-id>` SHALL follow `<vendor>-<version>[-<variant>]-<mode>` in lowercase kebab-case. Every optional segment SHALL keep its stated position. `<vendor>` is the model family. `<version>` is the version, with dots written as dashes and the model's `v`/`M`/`K` prefix kept. `<variant>` is the optional size or build token. `<mode>` is the reasoning mode named by the source (`extra`, `high`, `max`, `xhigh`). A segment the source name does not provide SHALL be omitted rather than invented. The bracketed reproduction note SHALL NOT appear in the id. That note covers thinking time, `Chat`, and credit or cost commentary. Each module SHALL export the display `name` in the model's own capitalization. Each module SHALL also export a `description` that repeats the name in more detail. That description SHALL include the bracketed note when the source run had one.

#### Scenario: The catalog lists the authored engines before `pentix`

- **GIVEN** the built-in demo-engine catalog
- **WHEN** a consumer lists the engine ids
- **THEN** the list starts with `delphi5` and `random`
- **AND** it continues with `claude-opus-5-5-extra`, `claude-sonnet-5-5-extra`, `deepseek-v4-flash-1107-max`, `deepseek-v4-pro-max`, `glm-5-3-flash-extra`, `minimax-m3-1-flash-extra`, `chat-gpt-6-luna-extra-high`, `gemini-4-argon-high`, `glm-5-3-max`, `kimi-k3-1-pro-max`, `mimo-v2-6-pro-max`, `minimax-m4-xhigh`, and `qwen-4-max-xhigh` in that order
- **AND** the list ends with `pentix`
- **AND** the list holds sixteen engines in total
- **AND** no engine with id `qwen-4-max` is registered
- **AND** no engine with id `gigachat` is registered

#### Scenario: An authored engine's id is its file-name prefix

- **GIVEN** the module `packages/pentix-core/src/demo-engines/minimax-m4-xhigh-demo-engine.ts`
- **WHEN** the catalog registers it
- **THEN** the registered engine's id is `minimax-m4-xhigh`
- **AND** the file name matches `<engine-id>-demo-engine.ts`

#### Scenario: The file name carries the vendor, version, variant, and mode

- **GIVEN** an authored engine produced by Kimi K3.1 in Pro Max mode after 5 minutes of thinking
- **WHEN** its module is named
- **THEN** the id is `kimi-k3-1-pro-max`
- **AND** its display name is `Kimi K3.1 Pro Max`
- **AND** the 5 minutes appear nowhere in the id

#### Scenario: A source with a mode but no variant omits the variant

- **GIVEN** an authored engine produced by GLM-5.3 in Max mode with no bracketed note
- **WHEN** its module is named
- **THEN** the id is `glm-5-3-max`
- **AND** no variant segment is invented

#### Scenario: The replacement engine keeps the Qwen vendor and its new mode

- **GIVEN** an authored engine produced by Qwen4 in Max XHigh mode after 15 minutes of thinking
- **WHEN** its module is named
- **THEN** the id is `qwen-4-max-xhigh`
- **AND** its display name is `Qwen 4 Max XHigh`
- **AND** the 15 minutes and the `$1` cost appear nowhere in the id

#### Scenario: The description repeats the name and keeps the bracket note

- **GIVEN** an authored engine whose source name is `Gemini 4 Argon High (20 min thingking $2 cost)`
- **WHEN** a consumer reads its `description`
- **THEN** the description names Gemini 4 Argon in High mode
- **AND** it mentions the 20 minutes of thinking and the `$2` cost
- **AND** it summarizes the planning strategy rather than restating the action alphabet

### Requirement: A plan drops before it side-steps

An engine's action log SHALL end at `H` whenever the placement it chose is reachable by a straight drop in the target column. The single post-drop action code SHALL be emitted only when the chosen placement cannot be reached by a straight drop. Such a placement is a pocket under an overhang or a side hole. The engine SHALL reach it through the state path. The log SHALL end at `H`, at exactly one `L`, `R`, `C`, or `A` after `H`, or at one final `L`, `R`, `C`, or `A` that the following tick locks. A log with a code after `H` SHALL carry no second hard drop. An engine that does not need a last action SHALL NOT emit one. A plan for a placement reachable by a drop SHALL be the same log with any trailing action code removed.

#### Scenario: A drop-reachable placement ends at the drop

- **GIVEN** a board on which the chosen placement is reachable by a straight drop in the target column
- **WHEN** an engine plans that placement
- **THEN** the log's last code is `H`
- **AND** no `L` or `R` follows it

#### Scenario: An empty board never needs a side-step

- **GIVEN** any built-in engine and an empty board on which the active piece can be placed
- **WHEN** the engine plans
- **THEN** its log ends at `H`
- **AND** it carries no post-drop lateral code

#### Scenario: Only a pocket earns a post-drop side-step

- **GIVEN** a board whose best placement sits under an overhanging settled cell, reachable only by dropping one column aside and side-stepping on the last tick
- **WHEN** the engine plans that placement
- **THEN** the log ends with `H` followed by exactly one `L`, `R`, `C`, or `A`
- **AND** no second drop follows it

#### Scenario: A side hole takes a final action without a hard drop

- **GIVEN** a board whose best placement fills a side hole and needs a final action before the locking tick
- **WHEN** the engine plans that placement
- **THEN** the log ends with one `L`, `R`, `C`, or `A`
- **AND** the following tick locks the piece in that placement

### Requirement: An authored plan function is adapted by one shared wrapper

`pentix-core` SHALL provide one shared adapter on the demo-engine toolkit that turns an authored plan function — typed `(board: number[][], piece: { row: number; column: number }[][], position: { row: number; column: number }) => string` — into a contract `plan(board, piece, position): DemoActionLog`. On every call the adapter SHALL deep-copy the read-only board rows and piece cells into fresh mutable arrays. It SHALL clone the position. It SHALL run the authored function inside `try`/`catch` and return the empty log when the function throws. It SHALL normalize the result to a legal log. It SHALL keep only `L`, `R`, `C`, `A`, and `H`. It SHALL keep at most one `L`, `R`, `C`, or `A` after the first `H`. It SHALL drop everything after that code. The adapter SHALL return the empty log for an empty result or a non-string result. Every AI-authored engine module SHALL expose `plan` through that adapter and SHALL keep the authored body as its planner. It SHALL NOT hand-edit the strategy.

#### Scenario: The contract inputs are copied before the authored plan runs

- **GIVEN** an AI-authored engine whose body writes to the `board` or `piece` it receives
- **WHEN** the demo calls the engine's `plan` with a session's board, piece, and position
- **THEN** the session's board and piece are unchanged
- **AND** the next call plans from the same board the demo passed

#### Scenario: Only demo action codes survive the wrapper

- **GIVEN** an authored plan that returns `"LLXH!"`
- **WHEN** the adapter normalizes the result
- **THEN** the returned log is `LLH`

#### Scenario: Nothing follows the post-drop move

- **GIVEN** an authored plan that returns `"RHHLC"`
- **WHEN** the adapter normalizes the result
- **THEN** the returned log is `RHL`
- **AND** no second drop follows the first `H`

#### Scenario: A throwing plan yields no actions

- **GIVEN** an authored plan that throws for the board it receives
- **WHEN** the demo calls the engine's `plan`
- **THEN** the engine returns the empty log
- **AND** the demo board keeps ticking under gravity

#### Scenario: A legal log passes through unchanged

- **GIVEN** an authored plan that returns `"CLRHR"`
- **WHEN** the adapter normalizes the result
- **THEN** the engine returns exactly `CLRHR`

### Requirement: Every demo engine declares its provider

Every `DemoEngine` SHALL expose a non-empty `provider` string beside `id`, `name`, `description`, and `plan`. The registry SHALL reject an engine whose provider is empty. The provider SHALL be the model vendor or family, not the reasoning mode. The provider SHALL be the value the rail groups and compares when it builds a provider-diverse default.

#### Scenario: An engine exposes its provider

- **GIVEN** the built-in engine `gemini-4-argon-high`
- **WHEN** a consumer reads it
- **THEN** its provider is `Google`

#### Scenario: An engine without a provider is rejected

- **GIVEN** a candidate engine whose provider is missing or empty
- **WHEN** the registry registers it
- **THEN** the registry raises an error that names the engine or the provider
- **AND** the registry keeps the engines it already accepted

### Requirement: The `pentix` engine ranks placements by selection branches

`pentix-core` SHALL register a hand-written demo engine with id `pentix`, name `Pentix`, provider `Pentix`, and a non-empty description. The engine SHALL be the registry default and the main board's attract engine. Its `plan` SHALL select one placement from a candidate set and return the action log that reaches it.

The engine SHALL search a graph of action-slot states. A state SHALL be `(row, column, orientationIndex)`, and the start state SHALL be the received position and orientation `0`. From a state, the engine SHALL apply `L`, `R`, `C`, or `A` when every cell fits inside the board and no settled cell blocks it. It SHALL then apply one gravity tick. It SHALL add the next state only when that tick moves the piece down.

From every state, the engine SHALL add three candidate families. The first is `H` to the lowest row of the state's column and orientation. The second is `H` then one `L`, `R`, `C`, or `A`. This family applies only when the hard drop moves the piece down at least one row and every cell fits. Gravity settles the candidate. A hard drop that locks the piece on the spot SHALL add no post-drop action candidate. The third is one `L`, `R`, `C`, or `A` at the state row when the action fits and the following tick would lock the piece. Candidate cells SHALL be the settled cells. The engine SHALL drop a candidate whose occupied cell set equals another candidate's set. The log SHALL be the parent action chain, then `H`, then the optional action, or the parent action chain then the final action. A log SHALL end at `H`, at exactly one `L`, `R`, `C`, or `A` after `H`, or at one final `L`, `R`, `C`, or `A` that the next tick locks. A log SHALL NOT carry a second `H`. For equal cells, rank a log ending at `H` first, one post-drop action second, and a final action last. Within one kind, keep the shorter log. A rotation SHALL use an in-place fit check and SHALL NOT model a wall kick.

For each candidate, the engine SHALL place the piece on a copy of the board. It SHALL remove every full row with the game's row shift. It SHALL then compute these metrics on the resulting board.

- `clearedLineCount` is the number of removed rows.
- `holeCount` counts the empty cells with at least one occupied cell above them in the same column, at any distance.
- `newHoleCount` is `holeCount` of the result minus `holeCount` of the input board. It can be negative.
- A well cell is an empty cell with an occupied cell or a board wall on both sides. No mino lies directly above it.
- A deep well cell is a well cell with at least two well cells directly above in the same column. No occupied cell lies between them.
- `deepWellCellCount` counts the deep well cells on the board.
- `gapCount` is `holeCount + deepWellCellCount`. A cell that is both a hole and a deep well cell adds `2`.
- `newGapCount` is `gapCount` of the result minus `gapCount` of the input board. It can be negative.
- `holeStackCount` sums, over every hole, the count of occupied cells above that hole in its column.
- `pieceDensityCount` sums, over every final candidate cell that survives the clears, the count of its `4` orthogonal neighbours that are occupied or outside the board. A border neighbour counts as occupied. The metric adds `4` for every final candidate cell that a clear removes.
- `pieceTopRow` is the smallest row index among the final candidate cells that survive the clears. It is `-1` when every final candidate cell is cleared.
- `pieceBottomRow` is the largest row index among the final candidate cells that survive the clears. It is `-1` when every final candidate cell is cleared.
- `pieceLowestPosition` compares `pieceTopRow` high, then `pieceBottomRow` high.
- `clearedTopRow` is the smallest row index among the removed rows before the removal, or the board height when the candidate clears no row.

The engine SHALL keep the highest-ranked branch that holds a candidate, then SHALL rank that branch's candidates with this order.

1. Branch 1 holds every candidate whose `newGapCount` is negative. It ranks by `gapCount` low, `clearedLineCount` high, `pieceDensityCount` high, `pieceLowestPosition`, `holeStackCount` low, then `clearedTopRow` low.
2. Branch 2 holds every candidate whose `clearedLineCount` is positive and greater than or equal to the orientation's mino count minus `2`, when branch 1 holds no candidate. It ranks by `clearedLineCount` high, `gapCount` low, `pieceDensityCount` high, `pieceLowestPosition`, `holeStackCount` low, then `clearedTopRow` low.
3. Branch 3 runs only when branch 1 and branch 2 hold no candidate. It holds every remaining candidate with a positive `clearedLineCount` and a `newGapCount` of zero or less. It ranks by `clearedLineCount` high, `pieceDensityCount` high, `pieceLowestPosition`, `holeStackCount` low, then `clearedTopRow` low.
4. Branch 4 runs only when branches 1, 2, and 3 hold no candidate. It holds every remaining candidate with a positive `clearedLineCount` and a `newHoleCount` of zero or less. It ranks by `clearedLineCount` high, `gapCount` low, `pieceDensityCount` high, `pieceLowestPosition`, `holeStackCount` low, then `clearedTopRow` low.
5. Branch 5 runs only when branches 1, 2, 3, and 4 hold no candidate. It holds every remaining candidate with a `newGapCount` of zero or less. It ranks by `holeCount` low, `pieceLowestPosition`, `pieceDensityCount` high, then `holeStackCount` low.
6. Branch 6 runs only when branch 5 holds no candidate. It holds every remaining candidate with a `newHoleCount` of zero or less. It ranks by `gapCount` low, `pieceDensityCount` high, `pieceLowestPosition`, then `holeStackCount` low.
7. Branch 7 runs when every remaining candidate raises the hole count. It ranks by `holeCount` low, `gapCount` low, `pieceDensityCount` high, `pieceLowestPosition`, then `holeStackCount` low.

A remaining tie after the last comparator SHALL select one candidate uniformly at random. When the candidate set is empty, `plan` SHALL return the empty log. `plan` SHALL NOT mutate the board, the piece, or the position.

The node tests for this engine SHALL display each compared placement as an ASCII board picture. Each picture SHALL use `#` for an occupied cell and `.` for a free cell, and SHALL keep the board rows in board order.

#### Scenario: The candidate set includes a last-tick pocket

- **GIVEN** a board whose only hole is a bottom-row cell under an overhang, with a clear drop column beside it
- **WHEN** the `pentix` engine plans the one-mino piece
- **THEN** its log ends with `H` and one `R`
- **AND** the piece settles in the pocket
- **AND** the resulting board holds no hole

#### Scenario: The candidate set includes a final action into a side hole

- **GIVEN** a board whose only gap decrease fills a side hole and needs a final action without a hard drop
- **WHEN** the `pentix` engine plans
- **THEN** its log ends with one `L`, `R`, `C`, or `A`
- **AND** the placement fills that hole and lowers `gapCount`
- **AND** the following tick locks the piece at that placement

#### Scenario: The candidate set includes a last-tick rotation

- **GIVEN** a board whose chosen placement is reachable only by a rotation after the drop
- **WHEN** the `pentix` engine plans
- **THEN** its log ends with `H` and one `C` or `A`
- **AND** no second `H` follows it

#### Scenario: The graph reaches a lower-row placement

- **GIVEN** a board whose chosen placement is reachable only by a rotation at a lower row before the hard drop
- **WHEN** the `pentix` engine plans
- **THEN** the log carries that rotation before `H`
- **AND** the piece settles in the chosen placement

#### Scenario: A straight drop ends the log

- **GIVEN** a board where the chosen placement is reachable by a straight drop
- **WHEN** the `pentix` engine plans
- **THEN** the log ends at `H`
- **AND** no code follows it

#### Scenario: A gap decrease outranks a large clear

- **GIVEN** a board where one candidate lowers `gapCount` and another candidate clears three rows but raises `gapCount`
- **WHEN** the `pentix` engine plans
- **THEN** it chooses the candidate that lowers `gapCount`

#### Scenario: Branch 2 outranks a hole-free one-line clear

- **GIVEN** a board where one candidate clears three rows and adds a hole, and another candidate clears one row and adds no hole
- **WHEN** the `pentix` engine plans
- **THEN** it chooses the three-row clear
- **AND** the result carries the extra hole

#### Scenario: Branch 3 accepts a gap-neutral one-row clear

- **GIVEN** a board where no candidate clears two rows, one candidate clears one row and adds no gap, and another clears no row
- **WHEN** the `pentix` engine plans
- **THEN** it chooses the one-row clear

#### Scenario: Branch 5 prefers a lower piece top mino when no row clears

- **GIVEN** a board where no candidate clears a row, every candidate adds no gap, the hole counts are equal, and the candidates differ in `pieceTopRow`
- **WHEN** the `pentix` engine plans
- **THEN** it chooses the candidate with the largest `pieceTopRow`

#### Scenario: Last branch prefers the fewest holes

- **GIVEN** a board where every candidate adds at least one hole and the candidates add different hole counts
- **WHEN** the `pentix` engine plans
- **THEN** it chooses the candidate with the smallest `holeCount`

#### Scenario: Density and hole stack break a full tie

- **GIVEN** two candidates with equal cleared lines, `newHoleCount`, and `pieceTopRow`
- **WHEN** the candidates differ in `pieceDensityCount` and then in `holeStackCount`
- **THEN** the engine chooses the higher `pieceDensityCount`
- **AND** when that count also ties, it chooses the lower `holeStackCount`

#### Scenario: The cleared row height breaks a clearing tie

- **GIVEN** two candidates with equal cleared lines, density, `pieceTopRow`, and hole stack, and clears at different row heights
- **WHEN** the `pentix` engine plans
- **THEN** it chooses the candidate with the smaller `clearedTopRow`

#### Scenario: A full tie uses the random source

- **GIVEN** a board whose candidates tie on every comparator in their branch
- **WHEN** `Math.random` answers `0`
- **THEN** the engine chooses the first tied candidate
- **AND** when `Math.random` answers a value close to `1`, it chooses the last tied candidate

#### Scenario: A blocked board yields no actions

- **GIVEN** a board on which the piece has no placement
- **WHEN** the `pentix` engine plans
- **THEN** it returns the empty log

#### Scenario: The plan is legal and leaves its inputs unchanged

- **GIVEN** any board with a placement
- **WHEN** the `pentix` engine plans
- **THEN** the log holds only `L`, `R`, `C`, `A`, and `H`
- **AND** the log holds no `T`
- **AND** the log ends at `H`, at one `L`, `R`, `C`, or `A` after `H`, or at one final `L`, `R`, `C`, or `A` that the next tick locks
- **AND** the board, the piece, and the position are unchanged

#### Scenario: A placement test displays its board as ASCII

- **GIVEN** the node test of a branch or a tiebreak
- **WHEN** a reader opens the test
- **THEN** the compared placement appears as rows of `#` and `.`
- **AND** the rows follow board order from top to bottom

