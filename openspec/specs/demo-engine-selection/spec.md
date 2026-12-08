# demo-engine-selection Specification

## Purpose
TBD - created by archiving change select-demo-engines. Update Purpose after archive.
## Requirements
### Requirement: The rail chooses from the AI-authored catalog

The browser client SHALL build the rail from an available engine set, not from the registry's first twelve entries. The available set SHALL be every registered engine whose id is neither `delphi5` nor `random`. The available set SHALL preserve registry order. The main board's attract-demo engine SHALL NOT join the available set.

#### Scenario: The available set excludes the main-board and random engines

- **GIVEN** the built-in catalog
- **WHEN** the client reads the available demo engines
- **THEN** the set holds `claude-opus-5-5-extra`, `claude-sonnet-5-5-extra`, `deepseek-v4-flash-1107-max`, `deepseek-v4-pro-max`, `glm-5-3-flash-extra`, `glm-5-3-max`, `minimax-m3-1-flash-extra`, `minimax-m4-xhigh`, `chat-gpt-6-luna-extra-high`, `gemini-4-argon-high`, `kimi-k3-1-pro-max`, `mimo-v2-6-pro-max`, and `qwen-4-max-xhigh`
- **AND** the set holds no `delphi5`
- **AND** the set holds no `random`

#### Scenario: The chooser groups the available engines by provider

- **GIVEN** the available set
- **WHEN** the engine chooser renders
- **THEN** every row names an available engine and its provider
- **AND** the group of `claude-opus-5-5-extra` and `claude-sonnet-5-5-extra` is `Anthropic`
- **AND** the group of `gemini-4-argon-high` is `Google`

### Requirement: The default selection prefers different providers

`pentix-core` SHALL provide `defaultDemoEngineIds()`. It SHALL walk the available set in registry order and keep the first engine of each provider. When fewer than twelve engines are kept, it SHALL walk the remaining available engines again in registry order and append them. It SHALL stop at twelve ids. It SHALL return fewer than twelve ids when the available set holds fewer engines.

#### Scenario: The default fills one engine per provider first

- **GIVEN** the built-in catalog and nine providers
- **WHEN** the client reads the default selection
- **THEN** the first nine ids name nine different providers
- **AND** the list holds twelve ids
- **AND** the remaining three ids follow the catalog order of the providers that hold a second engine

#### Scenario: The default excludes the main-board and random engines

- **WHEN** the client reads the default selection
- **THEN** the list holds no `delphi5`
- **AND** the list holds no `random`

#### Scenario: A small catalog fills its available engines

- **GIVEN** an available set of three engines from three providers
- **WHEN** the client reads the default selection
- **THEN** the list holds exactly those three ids in registry order

### Requirement: A stored selection is normalized before use

The client SHALL normalize a stored `game.demoEngines` value through one shared helper. The helper SHALL drop an id that is not registered, is `delphi5`, or is `random`. It SHALL drop a repeated id and keep the first position. It SHALL keep at most twelve ids. It SHALL return the default selection when the field is absent.

#### Scenario: An unknown stored id is dropped

- **GIVEN** a stored selection `["gemini-4-argon-high", "missing-engine"]`
- **WHEN** the client normalizes it
- **THEN** the result holds only `gemini-4-argon-high`

#### Scenario: A repeated stored id keeps its first position

- **GIVEN** a stored selection `["kimi-k3-1-pro-max", "gemini-4-argon-high", "kimi-k3-1-pro-max"]`
- **WHEN** the client normalizes it
- **THEN** the result is `["kimi-k3-1-pro-max", "gemini-4-argon-high"]`

#### Scenario: A stored selection beyond twelve ids is trimmed

- **GIVEN** a stored selection of thirteen available engine ids
- **WHEN** the client normalizes it
- **THEN** the result holds the first twelve ids in stored order

#### Scenario: A removed rail engine is dropped

- **GIVEN** a stored selection that names `delphi5` or `random`
- **WHEN** the client normalizes it
- **THEN** the result holds neither id

#### Scenario: An absent field reads the default

- **GIVEN** a stored settings document without `game.demoEngines`
- **WHEN** the client hydrates the game
- **THEN** the rail uses `defaultDemoEngineIds()`

#### Scenario: An explicit empty list stays empty

- **GIVEN** a stored settings document whose `game.demoEngines` is `[]`
- **WHEN** the client hydrates the game
- **THEN** the rail holds no demo board

### Requirement: The chooser applies at most twelve engines to the live rail

The rail panel SHALL offer an `Engines` control that opens a modal chooser. The chooser SHALL list every available engine with its name, provider, and description. The chooser SHALL allow at most twelve checked engines. It SHALL disable an unchecked row when twelve are checked. The checked ids SHALL hold the current rail order first. A newly checked id SHALL join the end. `Apply` SHALL dispatch the checked ids in checked order. `Cancel` SHALL change nothing.

An applied selection SHALL replace the rail's demo boards with fresh sessions for the selected ids. It SHALL reuse the board set's game. It SHALL open each new session at the main session's current level, seed a fresh column, and start an empty log. It SHALL keep the main session, the player log, the main engine, the phase, the board-set origin, and the replay target unchanged. The new boards SHALL use the stable ids `demo-slot-1`, `demo-slot-2`, and so on.

#### Scenario: The chooser opens on the current selection

- **GIVEN** a rail that plays three selected engines
- **WHEN** the player opens the `Engines` chooser
- **THEN** those three rows are checked
- **AND** every other available engine is unchecked

#### Scenario: The chooser keeps the current rail slots

- **GIVEN** a rail whose slot 1 plays `qwen-4-max-xhigh` and slot 2 plays `gemini-4-argon-high`
- **WHEN** the player opens the chooser
- **THEN** `qwen-4-max-xhigh` shows slot `1`
- **AND** `gemini-4-argon-high` shows slot `2`
- **AND** Apply without a change keeps that order

#### Scenario: A thirteenth check is blocked

- **GIVEN** a chooser with twelve checked engines
- **WHEN** the player tries to check another engine
- **THEN** that row is disabled
- **AND** the selection stays at twelve

#### Scenario: Apply replaces the rail only

- **GIVEN** a player game with a main session and a rail that plays `gemini-4-argon-high` and `kimi-k3-1-pro-max`
- **WHEN** the player applies a selection of `mimo-v2-6-pro-max` and `qwen-4-max-xhigh`
- **THEN** `demo-slot-1` plays `mimo-v2-6-pro-max` with a fresh session
- **AND** `demo-slot-2` plays `qwen-4-max-xhigh` with a fresh session
- **AND** the main session id, board, statistics, and player log do not change
- **AND** the main board's engine does not change

#### Scenario: Cancel changes nothing

- **GIVEN** an open chooser with changed checkboxes
- **WHEN** the player closes it with `Cancel`
- **THEN** the rail keeps its sessions and engines
- **AND** the stored selection keeps its value

#### Scenario: A player game keeps running behind the chooser

- **GIVEN** a playing phase and an open chooser
- **WHEN** gravity intervals elapse
- **THEN** the player session keeps advancing
- **AND** the rail boards keep advancing

#### Scenario: The main board stays Delphi 5 on first load

- **GIVEN** a fresh page with no stored selection
- **WHEN** the first board set opens
- **THEN** the main board's attract demo engine is `delphi5`
- **AND** no rail board is `delphi5`

### Requirement: A replay runs every selected engine

A replay start SHALL build one rail board per engine in the normalized selection. Each rail board SHALL play the replayed game and SHALL import its finished session with that game's id. The main board SHALL stay the human replay session. The replay SHALL NOT start a rail board for an engine outside the selection.

#### Scenario: A replay starts only the selected engines

- **GIVEN** a selection of `gemini-4-argon-high` and `mimo-v2-6-pro-max`
- **WHEN** the player starts a replay of game `G`
- **THEN** the rail holds two boards
- **AND** each board plays game `G`
- **AND** no board plays `qwen-4-max-xhigh` or another unselected engine

#### Scenario: Each selected engine imports under its own id

- **GIVEN** a replay whose selected rail boards reach `game-over`
- **WHEN** the client sends their imports
- **THEN** every import carries `gameId` `G`
- **AND** every import carries the engine id of its board
- **AND** every body carries the board's `seedColumn` and log

#### Scenario: A better replay replaces that engine's result

- **GIVEN** a stored game result of `gemini-4-argon-high` with score `800`
- **WHEN** the replayed `gemini-4-argon-high` session reaches `1000`
- **THEN** the server stores the new session under that engine's AI user
- **AND** it replaces the stored row of that user for that game

#### Scenario: An equal or lower replay stores nothing

- **GIVEN** a stored game result of `kimi-k3-1-pro-max` with score `900`
- **WHEN** the replayed `kimi-k3-1-pro-max` session reaches `900` or less
- **THEN** the server stores no session for that engine
- **AND** the stored row keeps its value

