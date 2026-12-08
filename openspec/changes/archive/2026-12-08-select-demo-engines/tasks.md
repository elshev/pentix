## 1. Core engine contract and catalog

- [x] 1.1 Add `provider: string` to `DemoEngine` and `DemoEngineSummary` in `packages/pentix-core/src/demo-engine.ts`.
- [x] 1.2 Validate `provider` in `assertDemoEngine` and include it in `DemoEngineRegistry.summaries()`.
- [x] 1.3 Add `provider` to every existing engine module. The `delphi5` and `random` modules use `Classic`. Claude modules use `Anthropic`. DeepSeek modules use `DeepSeek`. `glm-5-3-flash-extra` uses `Zhipu AI`. `minimax-m3-1-flash-extra` uses `MiniMax`. `chat-gpt-6-luna-extra-high` uses `OpenAI`. Step 1.11 removes the old `qwen-4-max` file.
- [x] 1.4 Create `gemini-4-argon-high-demo-engine.ts` from the attached `Gemini 4 Argon High (20 min thingking $2 cost).ts` plan, with provider `Google` and a description that names the High mode, the 20 minutes, and the `$2` cost.
- [x] 1.5 Create `glm-5-3-max-demo-engine.ts` from the attached `GLM-5.3 Max ().ts` plan, with provider `Zhipu AI` and a description that names the Max mode.
- [x] 1.6 Create `kimi-k3-1-pro-max-demo-engine.ts` from the attached `Kimi K3.1 Pro Max (5 min thinking).ts` plan, with provider `Moonshot AI` and a description that names the Pro Max mode and the 5 minutes.
- [x] 1.7 Create `mimo-v2-6-pro-max-demo-engine.ts` from the attached `MiMo-V2.6-Pro Max (2 hours thinking, $0.45 cost).ts` plan, with provider `Xiaomi` and a description that names the Pro Max mode, the 2 hours, and the `$0.45` cost.
- [x] 1.8 Create `minimax-m4-xhigh-demo-engine.ts` from the attached `MiniMax M4 XHigh(3-4 hours thinking, $2 cost).ts` plan, with provider `MiniMax` and a description that names the XHigh mode, the 3-4 hours, and the `$2` cost.
- [x] 1.9 Create `qwen-4-max-xhigh-demo-engine.ts` from the attached `Qwen 4 Max XHigh (15 min thinking, $1 cost).ts` plan, with provider `Alibaba` and a description that names the Max XHigh mode, the 15 minutes, and the `$1` cost.
- [x] 1.10 Wrap every new authored body with `adaptAuthoredPlan` and keep the authored body as the module's only planning code.
- [x] 1.11 Remove `qwen-4-max-demo-engine.ts`, its named export, and its catalog entry from `packages/pentix-core/src/demo-engines/index.ts`.
- [x] 1.12 Register the six new modules in catalog order after `chat-gpt-6-luna-extra-high`: `gemini-4-argon-high`, `glm-5-3-max`, `kimi-k3-1-pro-max`, `mimo-v2-6-pro-max`, `minimax-m4-xhigh`, `qwen-4-max-xhigh`.
- [x] 1.13 Export the new engine values and their modules from `packages/pentix-core/src/demo-engines/index.ts` and `packages/pentix-core/src/index.ts` so the catalog holds fifteen engines in total.
- [x] 1.14 Add `demoEngineAvailableIds()` that returns every registered id except `delphi5` and `random`, in registration order.
- [x] 1.15 Add `defaultDemoEngineIds()` that fills one engine per provider first, then fills the remaining slots in registration order, and stops at `12`.
- [x] 1.16 Add `normalizeDemoEngineIds(settings, registry)` that drops unknown, `delphi5`, and `random` ids, drops duplicates, trims to `12`, and returns the default for an absent field.

## 2. Core tests

- [x] 2.1 Extend `tests/pentix-core.test.mjs` with a provider test for every built-in engine and a rejection test for an empty provider.
- [x] 2.2 Assert the catalog holds the fifteen expected ids in order and registers no `qwen-4-max`.
- [x] 2.3 Assert each new engine's `id`, `name`, and `provider`, and that its `plan` returns only `L`, `R`, `C`, `A`, and `H`.
- [x] 2.4 Assert `defaultDemoEngineIds()` returns twelve ids, starts with nine distinct providers, excludes `delphi5` and `random`, and follows the documented second-pass order.
- [x] 2.5 Assert `normalizeDemoEngineIds` drops unknown, `delphi5`, `random`, and duplicate ids, trims to twelve, uses the default for an absent field, and keeps an explicit empty list empty.
- [x] 2.6 Assert the built package declaration exports `DemoEngine.provider` and the selection helpers.

## 3. Server settings schema

- [x] 3.1 Add `game.demoEngines` to `UserSettingsSchema` in `apps/pentix-server/src/api/schemas.ts` as an optional array of at most twelve unique engine ids.
- [x] 3.2 Validate every id against the built-in registry and reject `delphi5`, `random`, and an unknown id with `400 Bad Request`.
- [x] 3.3 Add a server test for a valid two-engine list, an empty list, thirteen ids, a repeated id, an unknown id, and `delphi5` or `random`.
- [x] 3.4 Update the OpenAPI settings test to assert `game.demoEngines` appears in the `UserSettings` schema.
- [x] 3.5 Show that `seedDemoEngineUsers` creates one AI user for each new engine on start. Show that it creates no duplicate for an engine that already owns a user.

## 4. Browser settings mapping

- [x] 4.1 Add `demoEngineIds: readonly DemoEngineId[]` to `GameSettings` in `apps/pentix-web/src/engine/gameReducer.ts`.
- [x] 4.2 Map `game.demoEngines` through `normalizeDemoEngineIds` in `gameSettingsFromUserSettings`, and include it in `userSettingsFromGameSettings`.
- [x] 4.3 Update `settingsSaveDecision` so a hydrated engine selection is not written back before the player changes it.
- [x] 4.4 Extend `apps/pentix-web/src/settings/settingsCache.ts` to accept and round-trip `game.demoEngines`, rejecting a non-array, a non-string, an empty string, more than twelve ids, and a repeated id.
- [x] 4.5 Add web tests for the settings mapping, cache round trip, malformed engine list, cached fallback, and guest behavior.

## 5. Rail construction and live application

- [x] 5.1 Replace `demoBoardEngineIds()` in `gameReducer.ts` with the normalized `settings.demoEngineIds` and remove the first-twelve registry slice.
- [x] 5.2 Pass the selected ids into `createBoardSet` and `startSession`, so the initial load, `start`, `restart`, level start, replay, and demo restart all use the same selection.
- [x] 5.3 Add the `setDemoEngines` action and a rail-only rebuild. It reuses `state.game`, opens sessions at the main session level, seeds new columns, resets logs, and keeps the main session unchanged.
- [x] 5.4 Make `applySettings` rebuild the rail only when the normalized engine ids differ from the current boards.
- [x] 5.5 Keep `MAIN_DEMO_ENGINE_ID` at `delphi5` and keep the existing swap behavior.
- [x] 5.6 Add reducer tests for the initial/default rail, empty selection, selected list order, live apply with unchanged main session, and the `delphi5` main board.
- [x] 5.7 Add a reducer test that an applied selection during a player game keeps `playerLog`, `replay`, `boardSetOrigin`, and the main session id.

## 6. Engine chooser UI

- [x] 6.1 Add `SelectDemoEnginesDialog.tsx` under `apps/pentix-web/src/games/pentix/` using the shared `Modal` component.
- [x] 6.2 Group the available engines by `provider` and render each row with a checkbox, name, provider, and description.
- [x] 6.3 Show the rail slot number beside each selected engine and disable an unchecked row when the selection holds twelve.
- [x] 6.4 Add `Apply` and `Cancel`. `Apply` dispatches `setDemoEngines` with the selected ids in selected order and closes. `Cancel` changes nothing.
- [x] 6.5 Add an `Engines` button to the `RightPanel` toggle group and wire the dialog in `Game.tsx`.
- [x] 6.6 Add the dialog and control CSS to the game stylesheet, including a scroll area for thirteen rows.
- [x] 6.7 Add web tests for opening on the current selection, the twelve-row limit, apply, and cancel. Add a test that a player game keeps running behind the dialog.

## 7. Replay and high-score replacement

- [x] 7.1 Show that `startReplay` creates one rail board per normalized selection and no board for an unselected engine.
- [x] 7.2 Add a web test that a replay board imports with its own `engineId`, the replay `gameId`, `seedColumn`, and log.
- [x] 7.3 Add a web test that a replay cycle starts `delphi5` on the main board and the selected engines on the rail.
- [x] 7.4 Add a server test that a higher replay score for a selected engine replaces its stored game result. Add a test that an equal or lower score stores nothing.
- [x] 7.5 Show that the replay of an engine that the selection no longer holds sends no import for that engine.

## 8. Documentation and verification

- [x] 8.1 Update `README.md` for the engine chooser, `game.demoEngines`, the provider-diverse default, and the six new engines.
- [x] 8.2 Update `docs/foundation.md` for the fifteen-engine catalog, the replacement of `qwen-4-max`, the `provider` field, and the selection helpers.
- [x] 8.3 Update `GLOSSARY.md` with `provider`, `demo-engine selection`, and `default demo-engine selection`.
- [x] 8.4 Run `npm run build` and fix every TypeScript error.
- [x] 8.5 Run `npm run lint` and fix every reported problem.
- [x] 8.6 Run `npm test` and show that the core, server, database, and web suites pass with exit code `0`.
