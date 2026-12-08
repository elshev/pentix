## MODIFIED Requirements

### Requirement: Player settings persist for a signed-in player
The browser client SHALL keep the game settings of a signed-in player on the server and in the browser cache. After the session read answers, `Game.tsx` SHALL read `GET /v1/users/{id}/settings` once. A successful answer SHALL apply the stored document and SHALL replace the cache entry of that user. A network failure or a `5xx` answer SHALL apply the cached document of that user when one exists, and SHALL keep `DEFAULT_USER_SETTINGS` when none exists. The applied document SHALL map `game.rotateDirection` to the rotation direction, `game.showNextPiece` to the next-piece display, and `game.startingLevel` to the configured starting level. It SHALL apply the stored starting level to the next started or restarted session, and it SHALL not rewind the level of a running session. The client SHALL map `highScores.showAi` to the shared `showAiScores` value of the score surfaces. A missing group or field SHALL keep the default from `DEFAULT_USER_SETTINGS`. A guest SHALL keep the current defaults in memory, SHALL read no cache entry, and SHALL send no settings request. A failed first read SHALL log the failure without writing settings. After the first read settles, every change of a game setting or of `showAiScores` SHALL write the full document to the cache of the signed-in user. The same change SHALL send one `PUT /v1/users/{id}/settings` with the full document. A `200` answer SHALL write the answered document and `updated` value to the cache again. The client SHALL send no `PUT` before that first read settles, so a fresh page never writes defaults over stored values. A `401` answer SHALL call the existing token-rejection path. A failed replace SHALL keep the local value and the cache entry. It SHALL log the failure and SHALL let the next change send the full document again. A logout SHALL return the game settings and `showAiScores` to their defaults, and SHALL keep that user's cache entry for a later offline start.

#### Scenario: A signed-in page applies the stored settings

- **GIVEN** a stored document with clockwise rotation, the next piece shown, and
  starting level `3`
- **WHEN** the session read answers and the settings read answers
- **THEN** the rotation control reads `clockwise`
- **AND** the next-piece control reads `on`
- **AND** the next started session opens at level `3`
- **AND** the cache entry for that user holds the answered document

#### Scenario: A failed first read applies the cached settings

- **GIVEN** a cached document with clockwise rotation, the next piece shown, and
  starting level `3`
- **WHEN** the session read answers and the settings read fails with a network error
- **THEN** the rotation control reads `clockwise`
- **AND** the next-piece control reads `on`
- **AND** the next started session opens at level `3`

#### Scenario: A failed first read without a cache keeps the defaults

- **GIVEN** a signed-in page with no cache entry
- **WHEN** the settings read answers `500`
- **THEN** the game uses the default settings
- **AND** the client writes no settings document

#### Scenario: A guest keeps the defaults and sends nothing

- **GIVEN** a page with no token
- **WHEN** the page plays a game and changes a setting
- **THEN** the client sends no settings request
- **AND** the client writes no cache entry
- **AND** the values live for the page only

#### Scenario: A fresh page sends no replace before the read

- **GIVEN** a signed-in page whose settings read is still in flight
- **WHEN** the page renders and starts its attract demo
- **THEN** the client sends no `PUT /v1/users/{id}/settings`
- **AND** the first `PUT` waits for the read to settle

#### Scenario: A setting change writes the cache and the full document

- **GIVEN** a signed-in page whose settings read answered
- **WHEN** the player turns the next piece off and then raises the level
- **THEN** each change writes the full document to that user's cache
- **AND** each change sends one PUT
- **AND** each body carries the rotation, the next-piece value, the starting
  level, and the AI setting

#### Scenario: A failed replace keeps the local value and the cache

- **GIVEN** a signed-in page whose settings read answered
- **WHEN** the player changes a setting and the PUT fails
- **THEN** the control keeps the new value
- **AND** the cache keeps the new document
- **AND** the client logs the failure
- **AND** the next change sends the full document again

#### Scenario: A refused token returns the page to the guest defaults

- **GIVEN** a signed-in page whose settings request answers `401`
- **WHEN** the client handles the answer
- **THEN** the page drops the token through the existing rejection path
- **AND** the game settings return to their defaults

#### Scenario: Logout returns the guest defaults

- **GIVEN** a signed-in page with stored game settings
- **WHEN** the player logs out
- **THEN** the rotation, next-piece, starting-level, and AI values return to the
  defaults
- **AND** the cache entry of that user keeps the last document
- **AND** the next guest change sends no request
