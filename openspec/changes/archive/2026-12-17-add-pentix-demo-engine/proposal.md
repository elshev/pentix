# add-pentix-demo-engine

## Why

The built-in catalog holds fifteen demo engines, and none of them scores a placement with the branch rule the maintainer designed. That rule ranks a placement by cleared lines, holes, piece density, piece top row, hole stack, and cleared-row height. A dedicated `pentix` engine makes that rule part of the product. It becomes the main board's engine, so a visitor sees the rule first.

## What Changes

- Add one demo-engine module at `packages/pentix-core/src/demo-engines/pentix-demo-engine.ts` with id `pentix`, name `Pentix`, provider `Pentix`, and a description of the branch rule.
- The engine searches a state graph over `(row, column, orientationIndex)` to build every final placement. The engine applies each non-drop action, then one gravity tick, so lower-row moves and rotations before the drop enter the set. From every state it adds the hard drop and the hard drop followed by one last-tick `L`, `R`, `C`, or `A`, settled by gravity. It dedupes placements by their occupied cells and scores each one with the seven metrics of design D2.
- The engine selects a candidate with four selection branches in a fixed order. A branch with a candidate ends the selection. Each branch applies its own ordered tiebreaks and falls back to a random pick.
- Widen the shared last-tick action from `L` or `R` to `L`, `R`, `C`, or `A`. The contract type, the legal-log check, and the authored-plan adapter accept the wider set. The demo driver already applies the next code after `H`.
- Register the module last in `demo-engines/index.ts`, after `qwen-4-max-xhigh`. The catalog holds sixteen engines, and the rail offers `delphi5` plus every engine except `pentix` and `random`.
- Make `pentix` the main demo engine and the registry default. The main board opens on it. `delphi5` moves to the rail, so the rail no longer excludes `delphi5` and it excludes `pentix` and `random` instead.
- Change `DEFAULT_DEMO_ENGINE_ID` in `pentix-core` and `MAIN_DEMO_ENGINE_ID` in the browser client to `pentix`, so the client and the shared core name the same main engine.
- Add node tests with ASCII board pictures. They show every branch and tiebreak, the last-tick pocket, the legal log, the unchanged inputs, the empty board, and the blocked board.
- Update the core, browser, and server tests for the new main engine and the new rail exclusion.
- Update `GLOSSARY.md`, `README.md`, and `docs/foundation.md` with the engine, its metric terms, and the new main engine.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `demo-engines`: the catalog gains the hand-written `pentix` engine as its sixteenth entry, and the registry default becomes `pentix`. A new requirement defines the state graph, its `H` and `H` plus one `L`/`R`/`C`/`A` candidates, the seven placement metrics, the four selection branches, and the tiebreak order. The base contract, the drop-before-side-step rule, and the authored-plan adapter allow one rotation after `H`.
- `demo-engine-selection`: the available set excludes `pentix` and `random` instead of `delphi5` and `random`, so `delphi5` becomes selectable. The default four-engine selection becomes `delphi5`, `claude-opus-5-5-extra`, `deepseek-v4-flash-1107-max`, and `glm-5-3-flash-extra`.
- `demo-mode`: the main board's attract demo initializes on `pentix` instead of `delphi5`.
- `demo-boards`: the selected rail may hold `delphi5` and never holds `pentix`. The main board starts on `pentix`, the default rail starts on `delphi5`, and a board's last-tick action can be `L`, `R`, `C`, or `A`.
- `repository-documentation`: the documentation lists sixteen built-in engines, names the `pentix` strategy, and states that the main board opens on `pentix` while the rail offers `delphi5`.

## Impact

- **Affected code**: one new module in `packages/pentix-core/src/demo-engines/`, `packages/pentix-core/src/demo-engines/index.ts`, `packages/pentix-core/src/demo-engine.ts`, `packages/pentix-core/src/session-action.ts`, `packages/pentix-core/src/demo-engine-toolkit.ts`, `packages/pentix-core/src/index.ts`, and `apps/pentix-web/src/engine/gameReducer.ts`.
- **Tests**: `tests/pentix-core.test.mjs` gains the engine count, the catalog order, the module name, the default-engine assertions, the adapter cases for `HC` and `HCA`, and the ASCII placement fixtures. `tests/pentix-web.test.mjs` gains the `pentix` main engine and the `delphi5` rail slot. `tests/pentix-server.test.mjs` accepts `delphi5` in `game.demoEngines` and rejects `pentix`.
- **Docs**: `GLOSSARY.md`, `README.md`, and `docs/foundation.md`.
- **Unaffected**: storage, replay, HTTP endpoints, and the player game. The change adds no dependency, schema, or persisted state. A stored `game.demoEngines` value is normalized on read, so no migration is needed.
- **Affected teams**: the shared-core maintainers (engine catalog, default engine, and planner), the browser-client maintainers (main-engine constant and rail expectations), and the documentation maintainers. No storage or infrastructure team is involved.
- **Rollback plan**: revert the change commit. The new module is additive, and the registry rebuilds at runtime. The rollback removes the catalog entry, the named export, the default-engine edits, the main-engine constant, and the test changes. That restores the fifteen-engine catalog with `delphi5` on the main board and `pentix` absent. Sessions are not persisted, so no data migration or cleanup is needed.
