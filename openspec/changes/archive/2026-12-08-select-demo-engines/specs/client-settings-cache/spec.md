## ADDED Requirements

### Requirement: The cached document carries the demo-engine selection

The cached `settings` value SHALL accept `game.demoEngines` as an array of `0` to `12` non-empty strings without duplicates. The client SHALL treat a cached document as malformed when `game.demoEngines` fails one rule. Those rules reject a non-array, a non-string value, an empty string, more than `12` ids, and a repeated id. A malformed document SHALL answer `undefined`. The cache SHALL store the field unchanged with the rest of the document. The hydration path SHALL normalize the field through the shared helper before it reaches the rail.

#### Scenario: A cached selection reads back

- **GIVEN** a cached document with `game.demoEngines` `["gemini-4-argon-high", "kimi-k3-1-pro-max"]`
- **WHEN** the client reads the cache
- **THEN** the read answers the same two ids in the same order

#### Scenario: A malformed engine list is ignored

- **GIVEN** a cached document whose `game.demoEngines` is `"gemini-4-argon-high"` or `[1, 2]`
- **WHEN** the client reads the cache
- **THEN** the read answers `undefined`
- **AND** the page starts on the defaults

#### Scenario: A repeated cached id is ignored

- **GIVEN** a cached document whose `game.demoEngines` repeats one id
- **WHEN** the client reads the cache
- **THEN** the read answers `undefined`

#### Scenario: A settings change writes the selection

- **GIVEN** a signed-in page whose settings read answered
- **WHEN** the player applies a new engine selection
- **THEN** the cache for that user holds the full document with the new ordered ids
- **AND** the client sends one `PUT` with that full document

#### Scenario: A failed read applies the cached selection

- **GIVEN** a cached document with a selection and a settings read that fails with a network error
- **WHEN** the page hydrates
- **THEN** the rail uses the cached ids in their stored order

#### Scenario: A stored id that no longer exists is dropped

- **GIVEN** a cached document naming an engine that the current catalog does not register
- **WHEN** the page hydrates
- **THEN** the rail drops that id
- **AND** the other stored ids keep their order

#### Scenario: A guest writes no selection

- **GIVEN** a page with no authentication token
- **WHEN** the player applies an engine selection
- **THEN** the rail uses the selection in memory
- **AND** the client writes no cache entry
- **AND** the client sends no settings request
