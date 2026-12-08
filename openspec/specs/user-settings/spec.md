# user-settings Specification

## Purpose
TBD - created by archiving change add-user-settings. Update Purpose after archive.
## Requirements
### Requirement: One user holds one settings document

`pentix-core` SHALL define a JSON-serializable `UserSettings` value with an
optional `highScores` group and an optional `game` group. Every group and every
field SHALL be optional, so the empty object `{}` is a valid settings document.

The stored default SHALL be `{}`. A user with no stored settings SHALL read the
empty object, and every reader SHALL treat a missing group or field as the value
of `DEFAULT_USER_SETTINGS`. That default SHALL hide AI high-score rows, use
counterclockwise rotation, hide the next-piece preview, and start a game at level
`9`.

`DEFAULT_USER_SETTINGS` SHALL live in `packages/pentix-core/src/user-settings.ts`
so the server validation and the browser mapping read one value.

#### Scenario: A user without stored settings reads the empty object

- **GIVEN** a registered user with no `user_settings` row
- **WHEN** the user reads its settings
- **THEN** the answer carries `{}`
- **AND** the effective settings are the defaults

#### Scenario: The empty object is a valid replace

- **GIVEN** a user whose stored settings hide nothing and show the next piece
- **WHEN** the user replaces the document with `{}`
- **THEN** the stored document is `{}`
- **AND** the next read answers `{}`

#### Scenario: A partial document keeps the other defaults

- **GIVEN** a user whose stored document is
  `{ "game": { "startingLevel": 3 } }`
- **WHEN** the browser maps the document
- **THEN** the starting level is `3`
- **AND** the rotation is `counterclockwise`
- **AND** the next-piece preview is hidden
- **AND** AI high-score rows are hidden

### Requirement: PentixServer serves one authenticated settings resource
`PentixServer` SHALL expose `GET /v1/users/{id}/settings` and `PUT /v1/users/{id}/settings`. The GET operation SHALL answer `200 OK` with `{ "settings": <stored document>, "updated": <stored UTC date or null> }`. The PUT operation SHALL accept `{ "settings": <document> }`, replace the stored document with the validated document, record the current UTC date in `updated`, and answer `200 OK` with `{ "settings": <stored document>, "updated": <new UTC date> }`. The `updated` value SHALL be `null` when the user has no stored row or when the row predates the column. A write SHALL always answer a non-null UTC date string. Both operations SHALL require a bearer token. A missing, malformed, unknown, or expired token SHALL answer `401 Unauthorized` with the existing authentication message. A valid token whose user id differs from the path id SHALL answer `403 Forbidden`. A malformed path id SHALL answer `400 Bad Request`. A PUT body that is not a JSON object, is missing `settings`, or holds an invalid document SHALL answer `400 Bad Request`, and no write SHALL happen. The user JSON SHALL stay free of settings. `GET /v1/users` and `GET /v1/users/{id}` SHALL gain no field, and a settings write SHALL not change a user name, type, or engine binding.

#### Scenario: A user reads its own settings

- **GIVEN** a signed-in user with a stored document and a stored `updated` value
- **WHEN** the user sends `GET /v1/users/{id}/settings` with its token
- **THEN** the server answers `200`
- **AND** the answer carries that document
- **AND** the answer carries that `updated` value

#### Scenario: A user replaces its own settings

- **GIVEN** a signed-in user
- **WHEN** the user sends `PUT /v1/users/{id}/settings` with a valid document
- **THEN** the server answers `200`
- **AND** a later GET answers the replaced document
- **AND** its `updated` value is a UTC date string

#### Scenario: The first write fills a missing update time

- **GIVEN** a signed-in user whose row predates the `updated` column
- **WHEN** the user sends `GET /v1/users/{id}/settings`
- **THEN** the answer carries `updated` `null`
- **AND** the next valid PUT answers a non-null `updated` date

#### Scenario: A guest cannot read or write settings

- **GIVEN** a client with no bearer token
- **WHEN** the client sends `GET /v1/users/{id}/settings` or
  `PUT /v1/users/{id}/settings`
- **THEN** the server answers `401`
- **AND** the store holds no changed document

#### Scenario: One user cannot touch another user's settings

- **GIVEN** a signed-in user `Ada` and a different retained user `Bob`
- **WHEN** `Ada` sends `GET /v1/users/{bobId}/settings` or a PUT to that path
- **THEN** the server answers `403`
- **AND** the stored document of `Bob` keeps its value

#### Scenario: A settings write leaves the user row alone

- **GIVEN** a signed-in user with a name, a type, and a credential
- **WHEN** the user saves a settings document
- **THEN** `GET /v1/users/{id}` answers the same name and type
- **AND** a login with the same password still succeeds

### Requirement: User settings survive a restart
The SQLite store SHALL keep at most one `user_settings` row per user, keyed by the user id. A row holds the JSON text of the document. The document is `{}` when the user explicitly replaced it with the empty object. A nullable `updated` column holds the UTC date of the last replace. An absent row and a `{}` row both read as the empty document. The `updated` value of an absent row or a row written before the column SHALL read as `null`. The store SHALL read that row on demand, so a reopened store answers the same document and the same `updated` value. The in-memory store SHALL provide the same behavior for tests. A stored settings value that is not a JSON object SHALL fail the read with a storage error. A stored `updated` value that is neither `null` nor a UTC date string SHALL fail the read with a storage error. The read SHALL return no partial document.

#### Scenario: A stored document survives a reopen

- **GIVEN** a signed-in user who saved
  `{ "game": { "rotateDirection": "clockwise" } }`
- **WHEN** the SQLite store closes and opens the same file again
- **THEN** the user's settings read answers the same document
- **AND** it answers the same `updated` value

#### Scenario: The one row holds the whole document

- **GIVEN** a user with a stored document
- **WHEN** a test reads the `user_settings` row of that user
- **THEN** the row holds the JSON text of the document
- **AND** the row holds the UTC date of the last replace in `updated`
- **AND** no other row holds a settings field for that user

#### Scenario: An absent row keeps the default

- **GIVEN** a fresh store with no `user_settings` row
- **WHEN** the server reads the settings of a retained user
- **THEN** the answer carries `{}`
- **AND** the answer carries `updated` `null`
- **AND** no row is created by the read

#### Scenario: A row from the previous schema reads a null update time

- **GIVEN** a `user_settings` row whose `updated` value is `null`
- **WHEN** the server reads the settings of that user
- **THEN** the answer carries the stored document
- **AND** the answer carries `updated` `null`

#### Scenario: An invalid update time fails the read

- **GIVEN** a `user_settings` row whose `updated` value is `not-a-date`
- **WHEN** the store reads that row
- **THEN** it fails with a storage error
- **AND** it returns no partial document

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

