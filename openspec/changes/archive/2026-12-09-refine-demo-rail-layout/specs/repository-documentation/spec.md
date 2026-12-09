## MODIFIED Requirements

### Requirement: Repository documentation describes Pentix and the capabilities that ship

The repository SHALL document Pentix for a developer who has never seen it. That documentation SHALL include the glossary, the shared-code layout, the capabilities that exist today, and the work that is deliberately absent.

The documentation SHALL describe:

- the glossary terms `Mino`, `Piece`, `Board`, `BoardCell`, `GameLevel`, `Tick`, `PentixGame`, `PentixGameSession`, `User`, `Demo engine`, `Provider`, `Demo engine selection`, and `Next piece`, using the vocabulary of `shared-game-primitives`, `game-piece-set`, and `game-session-start` (a piece has a single `key` and no `name` field),
- the shared-code direction: `apps/pentix-web` (browser client), `apps/pentix-server` (`PentixServer`), and `packages/pentix-core`, which both applications consume,
- the capabilities as built: the shared primitives and `GameSessionEngine`, the REST endpoints and their persistence, and the browser client. That client has a board, a statistics popup, a level selector, an attract demo, and a demo-board rail. The rail holds one board per selected AI engine. The default selection holds four engines and prefers one engine per provider. The main board keeps `delphi5`, and the rail excludes `delphi5` and `random`. The rail uses three columns for one to nine boards and four columns for ten to twelve boards. The three-column boards use the larger mino. The `Engines` chooser is a flat list in catalog order. Each row holds a checkbox, the name, and an `i` info hint that reveals the description. It applies the ordered selection and stores it as `game.demoEngines`. Fifteen built-in engines exist: the classic `delphi5` and `random` engines, followed by the thirteen AI-authored engines `claude-opus-5-5-extra`, `claude-sonnet-5-5-extra`, `deepseek-v4-flash-1107-max`, `deepseek-v4-pro-max`, `glm-5-3-flash-extra`, `minimax-m3-1-flash-extra`, `chat-gpt-6-luna-extra-high`, `gemini-4-argon-high`, `glm-5-3-max`, `kimi-k3-1-pro-max`, `mimo-v2-6-pro-max`, `minimax-m4-xhigh`, and `qwen-4-max-xhigh`. Every engine carries a `provider`. The capabilities also cover the one-module-per-engine convention that the registry loads, and the file-naming grammar `<vendor>-<version>[-<variant>]-<mode>-demo-engine.ts` that an AI-authored engine follows. That grammar makes the vendor, version, variant, and mode readable from the file name,
- and the capabilities that are not built yet, stated as such rather than as finished work.

The documentation SHALL NOT describe shipped behaviour as future work. It SHALL NOT describe contracts that were removed. It SHALL NOT present a historical increment as the current scope.

#### Scenario: A new developer can place shared code

- **GIVEN** a developer is new to the repository
- **WHEN** they read the root documentation
- **THEN** they can identify where shared game-domain code belongs
- **AND** they can distinguish the browser application from the `PentixServer` application
- **AND** they can look up every glossary term the codebase uses

#### Scenario: The documentation matches the shipped client

- **GIVEN** the browser client that ships today
- **WHEN** a developer reads the documentation
- **THEN** the board, the statistics popup, the level selector, the attract demo, and the demo-board rail are described as present
- **AND** the `Engines` chooser and the stored `game.demoEngines` selection are described as present
- **AND** no shipped feature is listed as not implemented

#### Scenario: The demo rail is documented as a selection-driven capability

- **GIVEN** the browser client that renders one demo board per selected engine
- **WHEN** a developer reads the browser-client section of the documentation
- **THEN** the documentation describes the rail, its ordered selection, and its shared piece sequence
- **AND** it describes the four-engine provider-diverse default and the twelve-engine capacity
- **AND** it describes the count-driven column layout
- **AND** the documentation does not describe the rail as one board per registered engine
- **AND** the documentation does not describe the rail as exactly two hard-coded engines

#### Scenario: The chooser presentation is documented

- **GIVEN** a developer reading about the `Engines` chooser
- **WHEN** they look for its rows and its limits
- **THEN** the documentation describes a flat catalog-order list with no provider grouping
- **AND** it describes the checkbox, the engine name, and the `i` info hint per row
- **AND** it states that the chooser applies at most twelve engines

#### Scenario: The AI-authored engines and their naming convention are documented

- **GIVEN** a developer reading how demo engines are structured
- **WHEN** they look for the built-in catalog and the engine module convention
- **THEN** the documentation lists the fifteen built-in engines, the classic two first and the thirteen AI-authored ones after them
- **AND** it states the `<vendor>-<version>[-<variant>]-<mode>-demo-engine.ts` grammar and what each segment means, and that the bracketed run note is not part of the id
- **AND** it states that an authored plan function is wrapped by the shared adapter

#### Scenario: The remaining gaps are stated explicitly

- **GIVEN** the current implementation
- **WHEN** a developer reads the "not implemented yet" section
- **THEN** durable history endpoints, a PostgreSQL repository, multiplayer orchestration, and the missing browser-to-server connection are listed there
- **AND** nothing else is listed as missing

#### Scenario: The glossary keeps the current vocabulary

- **GIVEN** the glossary entries for pieces and games
- **WHEN** a developer reads them
- **THEN** a catalog piece is described by its single `key`
- **AND** no entry mentions a piece `name` field or the legacy `bi*` keys
- **AND** the demo-engine terms name the provider and the ordered rail selection
