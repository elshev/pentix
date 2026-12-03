# client-structure Specification

## Purpose

The browser client keeps each shared rule in one module, and it reaches a shared game rule through `pentix-core`. These requirements cover the request helper, the endpoint owner, the environment read, and the client id. They also cover the phase predicates, the level bounds, the piece geometry, the score surface, and the test fixtures.
## Requirements
### Requirement: The client holds each shared rule in one module

`apps/pentix-web/src` SHALL hold each rule that more than one module needs in exactly one module. A module that needs a shared rule SHALL import its owner and SHALL NOT restate the rule. The capability covers eight shared rules. They are the request helper, the endpoint owner, the environment read, and the client id. The other four are the phase predicate, the level bound, the piece geometry, and the score surface helper.

#### Scenario: One module trims the origin and appends a path

- **GIVEN** the client sources
- **WHEN** a reader searches for the code that trims a trailing slash and appends an API path
- **THEN** one function holds that code
- **AND** the endpoint module and the client log module both call it

#### Scenario: One module names the API version segment

- **GIVEN** an endpoint constant of `apps/pentix-web/src/api/endpoint.ts`
- **WHEN** a reader searches the client for the string `/v1`
- **THEN** no client module states that string
- **AND** every path constant calls `versionedPath` from `pentix-core`

#### Scenario: One module writes the bearer header

- **GIVEN** a client call that sends a bearer token
- **WHEN** the call builds its request headers
- **THEN** one helper answers the `authorization` value
- **AND** the authentication calls and the session import call that helper

#### Scenario: One module reads a build value

- **GIVEN** a module that needs a `VITE_` build value
- **WHEN** the module reads that value
- **THEN** one function casts `import.meta.env` and trims the answer
- **AND** the server origin read, the two Sentry reads, and the log level read call that function

#### Scenario: One module builds a client id

- **GIVEN** a client value that needs an identifier
- **WHEN** the page or the logger builds that value
- **THEN** one function answers the `crypto.randomUUID` value or its fallback
- **AND** no second module restates the fallback text

### Requirement: The client reuses the shared game rules of `pentix-core`

The client SHALL reach a game rule through the `#pentix/core` subpath. It SHALL NOT restate a rule that the core owns. The core owns the session level override, the action code mapping, the action alphabet, the user type list, the board size, and the level bounds.

#### Scenario: The level override comes from the core

- **GIVEN** a session and a level
- **WHEN** the client retunes that session
- **THEN** the client calls `withSessionLevel`
- **AND** the session keeps every other statistic

#### Scenario: The action dispatch comes from the core

- **GIVEN** a demo action code, a session, and its game
- **WHEN** the client applies that code
- **THEN** the client calls `applySessionAction`
- **AND** no client switch maps an action code to an engine call

#### Scenario: The action codes come from the core

- **GIVEN** the player action log of the client
- **WHEN** the reducer records a move, a rotation, a tick, or a drop
- **THEN** it appends the code from `SESSION_ACTIONS`
- **AND** no client module states the letter of a code

#### Scenario: The user type list comes from the core

- **GIVEN** a high-score row and its user type
- **WHEN** the client decodes that type
- **THEN** it calls `isUserType`
- **AND** the client states no second list of user types

#### Scenario: The level bounds come from the core

- **GIVEN** the level buttons of the controls
- **WHEN** the client builds the level list and clamps a chosen level
- **THEN** both read `MIN_GAME_LEVEL` and `MAX_GAME_LEVEL` from `pentix-core`
- **AND** the starting level of the default settings is `DEFAULT_DEMO_STARTING_LEVEL`

### Requirement: One phase predicate answers the player and demo phases

The client SHALL answer the player-phase test and the demo-phase test in one module. A view, a hook, and the reducer SHALL call those predicates instead of stating the phase comparison.

#### Scenario: One predicate answers the player phase

- **GIVEN** the client sources
- **WHEN** a reader searches for the code that tests the `playing` and `paused` phases together
- **THEN** one predicate holds that test
- **AND** the level change, the level read, the player log record, the current-row rule, and the controls call it

#### Scenario: One module holds the status label

- **GIVEN** a game phase
- **WHEN** the game screen renders its status line
- **THEN** one label record answers the text of that phase

### Requirement: One score surface serves the panel and the dialog

The panel and the game dialog SHALL render one score surface. The `AI` checkbox, the state line, the scroll body, and the loading message SHALL each have one owner.

#### Scenario: Both surfaces render one checkbox

- **GIVEN** the high-score panel and the game high-score dialog
- **WHEN** each renders its `AI` checkbox
- **THEN** both render the same component
- **AND** the two surfaces keep one shared value

#### Scenario: Both surfaces render one state line

- **GIVEN** a loading, failed, or empty score read
- **WHEN** each surface shows its state text
- **THEN** both call one state line helper

#### Scenario: One message announces the game read

- **GIVEN** the game high-score dialog
- **WHEN** its read starts
- **THEN** the overlay message and the dialog state line carry the same text
- **AND** the client states that text once

### Requirement: One fixture set serves the client test suite

`tests/pentix-web.test.mjs` SHALL build every game state, reducer, response stub, fetch stub, and high-score row through one fixture set. A test SHALL state only the values that it checks.

#### Scenario: One fixture builds a game state

- **GIVEN** a test that needs a game state
- **WHEN** the test builds that state
- **THEN** it calls the state fixture with a phase
- **AND** it states no identifier generator and no piece selector

#### Scenario: One fixture answers a response

- **GIVEN** a test that needs a fetch answer
- **WHEN** the test builds that answer
- **THEN** it calls the response fixture with a status and a body
- **AND** the test states no `json` method of its own

#### Scenario: One fixture builds a high-score row

- **GIVEN** a test that needs a decoded high-score row
- **WHEN** the test builds that row
- **THEN** it calls one row fixture
- **AND** the suite holds no second row fixture

### Requirement: The level label comes from the core

The client SHALL compose the level readout through one `pentix-core` rule. That
rule SHALL take the session level and the session extra level, and it SHALL answer
the label text. The client SHALL NOT hold a second list of the extra-level
thresholds, and it SHALL NOT join the fraction of the level itself.

#### Scenario: One rule holds the label

- **GIVEN** the client sources
- **WHEN** a reader searches for the code that builds the level readout text
- **THEN** one `pentix-core` rule answers that text
- **AND** the client states no extra-level threshold of its own

#### Scenario: The readout reads the session values

- **GIVEN** a session whose level is `9` and whose extra level is `2`
- **WHEN** the client builds the readout text
- **THEN** it passes both values to the core rule
- **AND** the rule answers `9.2`

