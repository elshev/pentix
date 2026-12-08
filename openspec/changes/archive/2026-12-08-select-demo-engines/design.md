## Context

The browser client creates one demo board per registered engine in `createBoardSet`, using `demoBoardEngineIds()` in `apps/pentix-web/src/engine/gameReducer.ts`. That helper slices the registry's first twelve engines. The rail therefore opens with `delphi5` in slot 1 and `random` in slot 2. The six new authored engines cannot appear because the first twelve entries are already taken.

`UserSettings` holds `highScores.showAi` and three `game` fields. The server validates the document with a strict Zod schema in `apps/pentix-server/src/api/schemas.ts`, and the browser caches the same document in `apps/pentix-web/src/settings/settingsCache.ts`. Neither path knows a demo-engine choice.

Replay already starts a whole board set from a stored game and imports every finished rail session with its `gameId`. `recordReplayedSession` in `apps/pentix-server/src/replayed-sessions.ts` keeps one best finished session per user per game and replaces a lower score. This change does not add a new replacement rule. It makes the rail contain the player's chosen engines so that rule sees every chosen engine.

## Goals / Non-Goals

**Goals:**

- Add the six attached authored engines and remove the superseded `qwen-4-max`.
- Describe each engine's provider, and use that value to build a provider-diverse default rail of up to twelve engines.
- Exclude `delphi5` and `random` from the rail and from the chooser.
- Persist the chosen engine ids per user and restore them before the first board set.
- Apply a chooser change to the live rail without replacing the main board session.
- Replay a stored game with every chosen rail engine and let each better result replace its stored per-engine game result.

**Non-Goals:**

- Change the main board's first-load engine (`delphi5`), its swap rule, or its session behavior.
- Add a new high-score replacement rule. The existing per-user, per-game rule stays the rule.
- Add a server endpoint for engine selection. The existing user-settings resource carries it.
- Remove historical high-score rows or AI users of the old `qwen-4-max`.
- Add a browser UI for server demo runs.

## Decisions

### D1. Add a required `provider` to the engine contract

`DemoEngine` and `DemoEngineSummary` gain `provider: string`. The registry rejects an empty provider. Each built-in module exports its provider beside `id`, `name`, `description`, and `plan`.

The provider values group the catalog without parsing ids:

| Provider | Engines |
| --- | --- |
| `Anthropic` | `claude-opus-5-5-extra`, `claude-sonnet-5-5-extra` |
| `DeepSeek` | `deepseek-v4-flash-1107-max`, `deepseek-v4-pro-max` |
| `OpenAI` | `chat-gpt-6-luna-extra-high` |
| `Google` | `gemini-4-argon-high` |
| `Zhipu AI` | `glm-5-3-flash-extra`, `glm-5-3-max` |
| `Moonshot AI` | `kimi-k3-1-pro-max` |
| `Xiaomi` | `mimo-v2-6-pro-max` |
| `MiniMax` | `minimax-m3-1-flash-extra`, `minimax-m4-xhigh` |
| `Alibaba` | `qwen-4-max-xhigh` |

*Alternative considered:* derive the provider from the id prefix. Rejected because `chat-gpt-6-luna-extra-high` does not start with `openai`, and future ids can share a prefix without sharing a provider.

### D2. Replace `qwen-4-max` with `qwen-4-max-xhigh`

The new module follows the existing authored-engine shape: a header that describes the source, `id`, `name`, `description`, `provider`, the authored `plan` body, and `export const plan = adaptAuthoredPlan(authoredPlan)`. The catalog removes the old module and its named export. No stored row is rewritten, so old `qwen-4-max` results stay readable history.

*Alternative considered:* keep both Qwen engines selectable. Rejected because the attachment explicitly replaces the old engine and the catalog already exceeds the rail's twelve slots.

### D3. Store an ordered array at `game.demoEngines`

`UserSettings` gains `game.demoEngines?: readonly string[]`.

- The array keeps an order. The rail assigns slot 1 to element 1 and so on.
- It holds at most twelve ids and no duplicate id.
- It never holds `delphi5` or `random`.
- Every id must be a registered engine at write time.
- An absent field means the computed default. An explicit empty array means an empty rail.

*Alternative considered:* a top-level `demoBoards` group. Rejected because the chosen engines change the game screen's rail, and `game` already holds the other screen settings that the save effect writes together.

### D4. Compute the default from provider uniqueness, then catalog order

`defaultDemoEngineIds()` lives in `pentix-core` beside the catalog and takes no arguments.

1. Walk the registered engines in registration order.
2. Skip `delphi5` and `random`.
3. Keep the first engine of each provider.
4. If fewer than twelve remain, walk the skipped engines again in registration order and append them.
5. Stop at twelve.

With the catalog below, the first pass keeps one engine per provider:

- Claude Opus 5.5 Extra
- DeepSeek v4 Flash 1107 Max
- GLM 5.3 Flash Extra
- MiniMax M3.1 Flash Extra
- Chat GPT 6 Luna Extra High
- Gemini 4 Argon High
- Kimi K3.1 Pro Max
- MiMo-V2.6-Pro Max
- Qwen 4 Max XHigh

The second pass fills three slots with Claude Sonnet 5.5 Extra, DeepSeek v4 Pro Max, and GLM-5.3 Max.

*Alternative considered:* hard-code twelve ids. Rejected because adding or removing an engine would need a second edit, and the selected default would not follow the catalog.

### D5. Add one helper that normalizes any stored selection

`normalizeDemoEngineIds(settings, registry)` returns a frozen array:

- Start from `settings.game?.demoEngines`.
- Drop ids that are not registered, `delphi5`, or `random`.
- Drop duplicates, keeping the first position.
- Keep the first twelve.
- When the field is absent, return `defaultDemoEngineIds()`.

The browser hydration, the cache reader, and the reducer all call this helper. A stored document that names a removed engine therefore opens a usable rail instead of an error. The server validates on write only, so an old stored document still reads.

### D6. Apply a chooser change to the rail only

Add the reducer action `{ type: 'setDemoEngines'; engineIds: readonly DemoEngineId[] }`. It updates `settings.demoEngineIds` and replaces `demoBoards` with fresh sessions for the new ids:

- Reuse `state.game`, so the new boards keep the current piece sequence.
- Create each new session at the main session's current level.
- Seed each session with a fresh random column.
- Reset the board logs.
- Keep `session`, `playerLog`, `mainEngineId`, `phase`, `boardSetOrigin`, and `replay` unchanged.
- Use stable slot ids `demo-slot-1` upward.

Changing the rail while a player game runs discards the unfinished old rail sessions. Finished sessions have already imported when they reached game over, so no stored result is lost.

*Alternative considered:* apply the selection on the next board set only. Rejected because the player would see no effect after closing the popup.

### D7. Hydrate the selection before the first board set

`createInitialState` keeps building the first board set from the default selection. The existing settings hydration then dispatches `applySettings` with the stored `game.demoEngines`. The reducer treats `applySettings` as a settings replacement. When the resolved ids differ from the current rail, the reducer rebuilds the demo boards through the same rail-only path as D6.

The save effect writes the field with the rest of the document. A guest keeps the value in memory and writes no settings, as today.

### D8. Replay uses the live selection and the existing import rule

`startSession` passes the chosen ids into `createBoardSet`, so a replay and every other new board set use the same selection as the live rail. Every chosen rail engine records its own log during a player board set. On game over, `useDemoSessionImport` sends each finished board with `gameId`, `engineId`, and `seedColumn`. The server replays the session under the engine's AI user and `recordReplayedSession` replaces that user's result only when the new score is higher.

The main board stays the human session during a replay, so the chosen engines are the AI side of the replay. The flow needs no separate replay-all call.

Sequence of a selection change and its save:

```mermaid
sequenceDiagram
  actor P as Player
  participant D as Engine dialog
  participant R as Game reducer
  participant S as Settings save
  participant B as Browser cache
  participant A as Server API
  P->>D: Tick engines and Apply
  D->>R: setDemoEngines(ids)
  R->>R: normalize, rebuild demo-slot boards from state.game
  R->>S: settings.demoEngineIds changed
  S->>B: write full document
  S->>A: PUT /v1/users/{id}/settings
  A-->>S: 200 { settings, updated }
  S->>B: write answered snapshot
```

Sequence of a replay:

```mermaid
sequenceDiagram
  actor P as Player
  participant W as Web client
  participant R as Game reducer
  participant E as Chosen engines
  participant I as Session import
  participant S as Server
  P->>W: Play stored game
  W->>R: replay { game, level }
  R->>R: createBoardSet with chosen ids
  R->>E: plan each rail piece
  P->>W: Play the human game
  E-->>R: each rail session reaches game-over
  R->>I: finished board with engineId and log
  I->>S: POST session import with gameId
  S->>S: recordReplayedSession compares best per user and game
  S-->>I: stored=true plus replacedSessionId when better
```

### D9. The chooser is a modal on the rail panel

`RightPanel` gains an `Engines` button in its toggle group. The button opens a `SelectDemoEnginesDialog` built on the existing `Modal` component. The dialog lists every registered engine except `delphi5` and `random`, grouped by provider, with a checkbox and the engine description.

- Selected rows follow the current order.
- The dialog disables an unchecked row when the selection holds twelve engines.
- `Apply` dispatches the new ordered list and closes.
- `Cancel` changes nothing.
- The dialog is available in every phase. A player game keeps running behind it.
- The current rail slot number appears beside each selected engine.

### D10. Keep the main board and the server demo runs unchanged

The main board still starts on `DEFAULT_DEMO_ENGINE_ID` (`delphi5`), and a swap still carries the arriving engine across starts. The server seeds one AI user per registered engine, so the new engines gain AI users on the next start. The server demo run still defaults to every registered engine. It gains the new engines without a selection rule.

## Risks / Trade-offs

- `qwen-4-max-xhigh` is a new AI user, while the old `qwen-4-max` user keeps its rows. The rail and future replays no longer write to the old user. Mitigation: treat old rows as history and remove nothing in this change.
- Adding `provider` breaks any out-of-tree engine module. Mitigation: the registry error names the missing member, and the six new modules plus the existing eight get the field in one pass.
- Rebuilding the rail mid-player-game discards unfinished rail sessions. Mitigation: a finished session imports at game over, and unfinished demonstrations have no stored result.
- A stored document can name an engine that a later release removes. Mitigation: D5 drops unknown ids and falls back to the default if the field is absent.
- The new 13-engine catalog makes server demo runs longer. Mitigation: the run service stays sequential and yields between pieces as today.
- Provider-diverse defaults can change when the catalog order changes. Mitigation: the catalog derives the default, and the code tests and documents it rather than storing it until the player saves a choice.

## Migration Plan

1. Deploy the server with the new schema and the new catalog first. The new `game.demoEngines` field is optional, so old documents still read and old clients still write valid documents.
2. Deploy the web client. It hydrates an old document to the default selection and writes the field on the first settings change.
3. The change needs no database migration. `user_settings.settings` holds JSON text, and the field is additive.
4. Rollback: deploy the previous web client first, then the previous server. The stored `game.demoEngines` field remains in the JSON, and the old code ignores it.

## Open Questions

None. The attachment replaces `qwen-4-max`, `delphi5` and `random` leave the rail, and the default fills up to twelve engines with provider diversity first.
