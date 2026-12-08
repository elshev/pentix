## REMOVED Requirements

### Requirement: The document holds four settings

**Reason**: The settings document gains a fifth field, `game.demoEngines`.

**Migration**: A stored document without `game.demoEngines` keeps reading. The client derives the default selection until the player saves a choice. No stored row needs a rewrite.

## ADDED Requirements

### Requirement: The document holds five settings

`UserSettings` SHALL hold these fields and SHALL reject every unknown group and every unknown field:

- `highScores.showAi` - a boolean that shows the AI high-score rows beside the human rows.
- `game.rotateDirection` - `clockwise` or `counterclockwise`.
- `game.startingLevel` - an integer from `MIN_GAME_LEVEL` (`0`) to `MAX_GAME_LEVEL` (`9`).
- `game.showNextPiece` - a boolean that shows the next-piece preview.
- `game.demoEngines` - an ordered list of demo-engine ids for the rail.

`game.demoEngines` SHALL hold zero to twelve ids. Every id SHALL be a registered demo engine. It SHALL NOT be `delphi5` or `random`. It SHALL NOT repeat. An absent field SHALL mean the provider-diverse default selection, and an explicit empty array SHALL mean an empty rail.

A document that holds a value outside this list SHALL fail with `400 Bad Request`, and the server SHALL keep the stored document unchanged.

#### Scenario: The five documented settings are accepted

- **GIVEN** a signed-in user
- **WHEN** the user sends
  `{ "highScores": { "showAi": true }, "game": { "rotateDirection": "clockwise", "startingLevel": 4, "showNextPiece": true, "demoEngines": ["gemini-4-argon-high", "kimi-k3-1-pro-max"] } }`
- **THEN** the server answers `200`
- **AND** the read answers the same document

#### Scenario: An empty engine list is accepted

- **GIVEN** a signed-in user
- **WHEN** the user sends `{ "game": { "demoEngines": [] } }`
- **THEN** the server answers `200`
- **AND** the read answers the empty list

#### Scenario: A level outside the bounds is rejected

- **GIVEN** a signed-in user
- **WHEN** the user sends `{ "game": { "startingLevel": 10 } }`
- **THEN** the server answers `400 Bad Request`
- **AND** the stored document keeps its previous value

#### Scenario: An unknown field is rejected

- **GIVEN** a signed-in user
- **WHEN** the user sends `{ "game": { "softDrop": true } }`
- **THEN** the server answers `400 Bad Request`
- **AND** the stored document keeps its previous value

#### Scenario: A value of the wrong type is rejected

- **GIVEN** a signed-in user
- **WHEN** the user sends `{ "highScores": { "showAi": "yes" } }`
- **THEN** the server answers `400 Bad Request`

#### Scenario: An unknown engine id is rejected

- **GIVEN** a signed-in user
- **WHEN** the user sends `{ "game": { "demoEngines": ["missing-engine"] } }`
- **THEN** the server answers `400 Bad Request`
- **AND** the stored document keeps its previous value

#### Scenario: A main-board or random engine is rejected

- **GIVEN** a signed-in user
- **WHEN** the user sends a list that holds `delphi5` or `random`
- **THEN** the server answers `400 Bad Request`
- **AND** the stored document keeps its previous value

#### Scenario: A repeated engine id is rejected

- **GIVEN** a signed-in user
- **WHEN** the user sends `{ "game": { "demoEngines": ["gemini-4-argon-high", "gemini-4-argon-high"] } }`
- **THEN** the server answers `400 Bad Request`

#### Scenario: Thirteen engine ids are rejected

- **GIVEN** a signed-in user
- **WHEN** the user sends a list of thirteen registered engine ids
- **THEN** the server answers `400 Bad Request`
- **AND** the stored document keeps its previous value

#### Scenario: An absent field keeps the default

- **GIVEN** a signed-in user
- **WHEN** the user sends `{ "game": { "startingLevel": 3 } }`
- **THEN** the server answers `200`
- **AND** the read answers a document without `game.demoEngines`
- **AND** the browser uses `defaultDemoEngineIds()`
