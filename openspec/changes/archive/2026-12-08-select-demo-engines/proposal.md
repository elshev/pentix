## Why

The rail always shows the first twelve registered engines in catalog order. It therefore spends slots on `delphi5` and `random` and gives the player no control. The catalog also lacks six newly authored engines. `Qwen 4 Max XHigh` supersedes its `qwen-4-max` engine. A player needs a persisted choice of up to twelve AI engines. The default must prefer different providers. A replay must let every chosen engine compete for a better game high score.

## What Changes

- Add the six attached authored engines to `pentix-core`:
  - `gemini-4-argon-high` - Gemini 4 Argon High
  - `glm-5-3-max` - GLM-5.3 Max
  - `kimi-k3-1-pro-max` - Kimi K3.1 Pro Max
  - `mimo-v2-6-pro-max` - MiMo-V2.6-Pro Max
  - `minimax-m4-xhigh` - MiniMax M4 XHigh
  - `qwen-4-max-xhigh` - Qwen 4 Max XHigh
- Replace `qwen-4-max` with `qwen-4-max-xhigh` in the built-in catalog. The change removes the old engine module and its catalog entry.
- Add a stable `provider` value to the demo-engine contract and to engine summaries, so the rail can prefer different providers.
- Build the rail from the player's selected engine ids instead of catalog order. `delphi5` and `random` are not rail choices.
- Add a default selection of up to twelve engines. The default fills one engine per provider first, then fills the remaining slots from the catalog order.
- Keep the main board's attract demo on `delphi5` on first load and after a restart.
- Add a rail popup that lists the available AI engines and lets the player choose at most twelve. The popup applies a selection to the live rail without disturbing the main board.
- Store the chosen engine ids in `UserSettings` as `game.demoEngines`. Validate them on the server, cache them in the browser, and restore them on the next signed-in page load.
- Make a game replay run every chosen rail engine. Each finished engine session imports against the replayed game, and the server replaces that engine's stored game result when the new score is higher.
- **BREAKING** for engine modules: every `DemoEngine` must now export a `provider`.
- **BREAKING** for older web builds: they do not know `game.demoEngines`, so the server must deploy before the web client.

## Capabilities

### New Capabilities

- `demo-engine-selection`: the available AI-engine catalog, the provider-diverse default, the twelve-engine limit, the chooser popup, and the live-rail application rules.

### Modified Capabilities

- `demo-engines`: the engine contract gains `provider`, and the catalog adds six engines and replaces `qwen-4-max`.
- `demo-boards`: rail slots come from the selected engine ids instead of registration order, and `delphi5` and `random` leave the rail.
- `user-settings`: the document gains `game.demoEngines`, with its bounds and validation.
- `client-settings-cache`: the cached document and the save/read path carry `game.demoEngines`.
- `repository-documentation`: the root documentation and the glossary describe the fifteen-engine catalog, the `provider` field, the chooser, and the stored selection.

## Impact

- `packages/pentix-core/src/demo-engine.ts`, `demo-engines/index.ts`, and thirteen engine modules.
- `apps/pentix-web/src/engine/gameReducer.ts`, `userSettings.ts`, `games/pentix/Game.tsx`, `RightPanel.tsx`, and a new engine-choice dialog.
- `apps/pentix-web/src/settings/settingsCache.ts`, `api/userSettings.ts`, and `api/sessionImport.ts`.
- `apps/pentix-server/src/api/schemas.ts`, `user-settings.ts`, `server.ts`, and the AI-user seeding path.
- `tests/pentix-core.test.mjs`, `tests/pentix-server.test.mjs`, `tests/pentix-web.test.mjs`, and `tests/pentix-database.test.mjs`, which assert the settings shape.
- `README.md`, `docs/foundation.md`, and `GLOSSARY.md`.

Rollback: remove `game.demoEngines` from the web client first, then revert the server schema and the engine catalog. The settings field is additive, so the stored document stays readable after a rollback. A rollback restores the old `qwen-4-max` module. High-score rows of `qwen-4-max-xhigh` remain historical rows.

Affected teams: web client, server API, shared core, and the demo-engine authors who must add `provider` to any out-of-tree engine module.
