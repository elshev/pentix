## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: A demo engine registry resolves engines by id

`pentix-core` SHALL provide a demo engine registry. The registry SHALL register engines under their `id` and resolve a registered engine by id. It SHALL list the registered engines in registration order. It SHALL also summarize them as `{ id, name, description, provider }` for consumers that render engines but never plan with them. Registration SHALL reject an engine whose `id` is not a non-empty lowercase kebab-case token. It SHALL reject an engine whose `name`, `description`, or `provider` is empty. It SHALL reject an engine whose `plan` is not a function. Every rejection SHALL raise an error that names the engine or the offending member. The registry SHALL reject a duplicate id and SHALL reject an unknown id with an error that names the id. The engine contract, the action alphabet, the registry, the default engine id, and every built-in engine SHALL be exported from the `pentix-core` public API. The default engine id SHALL be `delphi5`.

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

#### Scenario: The default engine is the classic heuristic

- **WHEN** the client resolves the default demo engine
- **THEN** it receives the engine with id `delphi5`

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
- **AND** the built-in modules are `delphi5-demo-engine.ts`, `random-demo-engine.ts`, `claude-opus-5-5-extra-demo-engine.ts`, `claude-sonnet-5-5-extra-demo-engine.ts`, `deepseek-v4-flash-1107-max-demo-engine.ts`, `deepseek-v4-pro-max-demo-engine.ts`, `glm-5-3-flash-extra-demo-engine.ts`, `glm-5-3-max-demo-engine.ts`, `minimax-m3-1-flash-extra-demo-engine.ts`, `minimax-m4-xhigh-demo-engine.ts`, `chat-gpt-6-luna-extra-high-demo-engine.ts`, `gemini-4-argon-high-demo-engine.ts`, `kimi-k3-1-pro-max-demo-engine.ts`, `mimo-v2-6-pro-max-demo-engine.ts`, and `qwen-4-max-xhigh-demo-engine.ts`
- **AND** no module is named `qwen-4-max-demo-engine.ts`
- **AND** every module's `id` equals its file-name prefix

#### Scenario: The built-in engines follow the module convention

- **GIVEN** every built-in engine, the two classic ones and the thirteen authored ones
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

`pentix-core` SHALL register the AI-authored planners produced from `docs/demo-engine-task.md` as built-in demo engines, after the existing `delphi5` and `random` engines, in this catalog order: `claude-opus-5-5-extra`, `claude-sonnet-5-5-extra`, `deepseek-v4-flash-1107-max`, `deepseek-v4-pro-max`, `glm-5-3-flash-extra`, `minimax-m3-1-flash-extra`, `chat-gpt-6-luna-extra-high`, `gemini-4-argon-high`, `glm-5-3-max`, `kimi-k3-1-pro-max`, `mimo-v2-6-pro-max`, `minimax-m4-xhigh`, and `qwen-4-max-xhigh`. The `qwen-4-max` module SHALL NOT be registered, because `qwen-4-max-xhigh` replaces it. The `GigaChat` answer SHALL NOT be registered, because it adds no strategy the other engines do not cover. An AI-authored engine module SHALL be named `<engine-id>-demo-engine.ts`. `<engine-id>` SHALL follow `<vendor>-<version>[-<variant>]-<mode>` in lowercase kebab-case. Every optional segment SHALL keep its stated position. `<vendor>` is the model family. `<version>` is the version, with dots written as dashes and the model's `v`/`M`/`K` prefix kept. `<variant>` is the optional size or build token. `<mode>` is the reasoning mode named by the source (`extra`, `high`, `max`, `xhigh`). A segment the source name does not provide SHALL be omitted rather than invented. The bracketed reproduction note SHALL NOT appear in the id. That note covers thinking time, `Chat`, and credit or cost commentary. Each module SHALL export the display `name` in the model's own capitalization. Each module SHALL also export a `description` that repeats the name in more detail. That description SHALL include the bracketed note when the source run had one.

#### Scenario: The catalog lists the authored engines after the built-ins

- **GIVEN** the built-in demo-engine catalog
- **WHEN** a consumer lists the engine ids
- **THEN** the list starts with `delphi5` and `random`
- **AND** it continues with `claude-opus-5-5-extra`, `claude-sonnet-5-5-extra`, `deepseek-v4-flash-1107-max`, `deepseek-v4-pro-max`, `glm-5-3-flash-extra`, `minimax-m3-1-flash-extra`, `chat-gpt-6-luna-extra-high`, `gemini-4-argon-high`, `glm-5-3-max`, `kimi-k3-1-pro-max`, `mimo-v2-6-pro-max`, `minimax-m4-xhigh`, and `qwen-4-max-xhigh` in that order
- **AND** the list holds fifteen engines in total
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
