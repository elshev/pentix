# client-settings-cache Specification

## Purpose
TBD - created by archiving change cache-user-settings-in-browser. Update Purpose after archive.
## Requirements
### Requirement: The browser keeps one cached document per signed-in user
`apps/pentix-web/src/settings/settingsCache.ts` SHALL own the browser settings cache. It SHALL expose a storage contract, a browser-storage accessor, `settingsCacheKey(userId)`, `readCachedUserSettings(storage, userId)`, and `writeCachedUserSettings(storage, userId, snapshot)`. The key SHALL be `pentix.settings.<userId>`. The stored value SHALL be the JSON object `{ version: 1, settings, updated }`, where `settings` is a JSON object and `updated` is `null` or a UTC date string. A write SHALL replace the whole entry. A read SHALL answer a `UserSettingsSnapshot`, or `undefined` when the entry is absent or outside that shape. A malformed entry SHALL NOT throw to its caller. A browser without `localStorage`, or a storage that refuses a read or a write, SHALL leave the cache empty and SHALL NOT stop the game. A guest SHALL read no cache entry and SHALL write none. One user's entry SHALL never answer a read for another user id.

#### Scenario: A written document reads back for its user

- **GIVEN** a browser storage with no entry for user `Ada`
- **WHEN** the client writes
  `{ settings: { game: { rotateDirection: "clockwise" } }, updated: "2026-12-08T10:00:00.000Z" }`
  for that user
- **THEN** the read for that user answers the same document and `updated` value
- **AND** the storage key is `pentix.settings.<adaId>`

#### Scenario: A second user reads no entry

- **GIVEN** a cached document for user `Ada`
- **WHEN** the client reads the cache for user `Bob`
- **THEN** the read answers `undefined`
- **AND** the entry of `Ada` keeps its value

#### Scenario: A malformed entry is ignored

- **GIVEN** a storage entry that holds the text `not-json`
- **WHEN** the client reads the cache for that user
- **THEN** the read answers `undefined`
- **AND** the page starts on the defaults instead of throwing

#### Scenario: A guest owns no entry

- **GIVEN** a page with no authentication token
- **WHEN** the player changes a setting
- **THEN** the client writes no cache entry
- **AND** the value lives for the page only

#### Scenario: A storage failure keeps the game playable

- **GIVEN** a browser whose `localStorage` throws on every access
- **WHEN** the page starts and the player changes the rotation direction
- **THEN** the game applies the value in memory
- **AND** the page shows no cache error

### Requirement: A settings change reaches the cache and the server
After the first settings read settles, a game setting change SHALL write the full document and the last known `updated` value to the cache. A `showAiScores` change SHALL write the same values. Each change SHALL send one `PUT /v1/users/{id}/settings` with the full document. The number SHALL be one `PUT` per change. A `200` answer SHALL write the answered `settings` and `updated` value to the cache again. A `401` answer SHALL call the existing token-rejection path. Any other failure SHALL keep the cache entry, keep the local value, and log one warning. A failed request SHALL NOT stop the next change from writing the cache and sending the full document again. The render that applies a read or a cache fallback SHALL send no `PUT`. A guest SHALL send no settings request.

#### Scenario: A change writes the cache before the request

- **GIVEN** a signed-in page whose settings read answered
- **WHEN** the player turns the next piece off
- **THEN** the cache for that user holds the full document with the next piece
  off
- **AND** the client sends one `PUT` with that full document

#### Scenario: A failed write keeps the cached value

- **GIVEN** a signed-in page with a current cache entry
- **WHEN** the player changes the starting level and the `PUT` fails
- **THEN** the control keeps the new level
- **AND** the cache keeps the new level
- **AND** the client logs one warning

#### Scenario: A successful write records the server time

- **GIVEN** a signed-in page
- **WHEN** a settings `PUT` answers
  `{ settings: <document>, updated: "2026-12-08T10:00:00.000Z" }`
- **THEN** the cache entry for that user holds that document and that `updated`
  value

#### Scenario: A refused token clears the identity

- **GIVEN** a signed-in page
- **WHEN** a settings request answers `401`
- **THEN** the page drops the token and the cached profile through the existing
  rejection path
- **AND** the game settings return to their defaults

#### Scenario: Two users keep separate entries

- **GIVEN** a browser where `Ada` set clockwise rotation and logged out
- **AND** `Bob` signs in and sets the next piece on
- **WHEN** each user signs in again
- **THEN** `Ada` reads her clockwise entry
- **AND** `Bob` reads his next-piece entry

### Requirement: A page open reads the server before the cache
When the authentication state answers a signed-in user, the page SHALL send one `GET /v1/users/{id}/settings`. A `200` answer SHALL apply the answered document. It SHALL replace the cache entry of that user with the answered `settings` and `updated` value, even when the cached document differs. A `401` answer SHALL use the existing token-rejection path and SHALL read no cache. A network failure or a `5xx` answer SHALL apply the cache entry of that user when one exists. A `400`, `403`, or `429` answer SHALL keep `DEFAULT_USER_SETTINGS` and SHALL read no cache. When no valid entry exists, the page SHALL keep `DEFAULT_USER_SETTINGS` and SHALL log the failed read. The applied source SHALL NOT change the game rule: the rotation direction, the next-piece preview, the starting level, and `showAiScores` SHALL come from one document. A missing group or field SHALL keep its value from `DEFAULT_USER_SETTINGS`.

#### Scenario: The server document wins over the cache

- **GIVEN** a cached document with clockwise rotation
- **WHEN** the settings read answers a document with counterclockwise rotation
- **THEN** the rotation control reads `anticlockwise`
- **AND** the cache holds the answered document

#### Scenario: A failed read applies the cached document

- **GIVEN** a cached document with clockwise rotation, the next piece shown, and
  starting level `3`
- **WHEN** the settings read fails with a network error
- **THEN** the rotation control reads `clockwise`
- **AND** the next-piece control reads `on`
- **AND** the next started session opens at level `3`

#### Scenario: A failed read without a cache keeps the defaults

- **GIVEN** a signed-in page with no cache entry
- **WHEN** the settings read answers `500`
- **THEN** the game uses `DEFAULT_USER_SETTINGS`
- **AND** the client writes no settings document

#### Scenario: A refused token reads no cache

- **GIVEN** a signed-in page with a cache entry
- **WHEN** the settings read answers `401`
- **THEN** the page drops the token and returns to the guest state
- **AND** the cached document does not reach the game

### Requirement: A fully offline page keeps the last accepted identity
`apps/pentix-web/src/auth/authStore.ts` SHALL keep the last accepted user profile under `pentix.auth.profile`. The value SHALL be `{ fingerprint, user, expiresAt }`. Here `fingerprint` is the SHA-256 fingerprint of the token, `user` holds the `AuthUser` fields, and `expiresAt` is the session expiry. The `AuthUser` fields SHALL include the boolean `isAdmin`. A profile whose `user` holds no `isAdmin` key SHALL read `isAdmin` `false`, so a profile from an earlier build stays valid. A profile whose `isAdmin` value is not a boolean SHALL count as malformed. The profile SHALL NOT hold the token. A register or login SHALL write the token and the profile. A successful session restore SHALL write the profile again. Logout and a `401` answer SHALL delete the token and the profile. When the session restore fails with a network error or a `5xx` answer, the page SHALL keep the token. It SHALL sign in with the profile when its fingerprint matches the token and its expiry is in the future. When the profile is absent, malformed, expired, or names another token, the page SHALL remain a guest until an online read answers. A `401` SHALL still delete the token and the profile.

#### Scenario: An offline start applies the cached settings

- **GIVEN** a browser that holds a token, a matching profile, and a cached
  settings document for that user
- **WHEN** the page opens while the server is unreachable
- **THEN** the header shows the cached user name
- **AND** the game applies the cached settings document

#### Scenario: A refused token deletes the profile

- **GIVEN** a stored token and a matching profile
- **WHEN** the session read answers `401`
- **THEN** the page deletes the token and the profile
- **AND** the next open plays as a guest

#### Scenario: A profile of another token is ignored

- **GIVEN** a stored token for one session and a profile whose `fingerprint` differs
- **WHEN** the page opens while the server is unreachable
- **THEN** the page plays as a guest
- **AND** no settings cache entry is read

#### Scenario: An expired profile is ignored

- **GIVEN** a stored token and a matching profile whose `expiresAt` is in the past
- **WHEN** the page opens while the server is unreachable
- **THEN** the page plays as a guest
- **AND** no settings cache entry is read

#### Scenario: A successful restore refreshes the profile

- **GIVEN** a stored token with an older profile
- **WHEN** the session read answers with the current user
- **THEN** the stored profile carries that user
- **AND** a later offline start shows that name

#### Scenario: A profile without the admin flag stays valid

- **GIVEN** a stored token and a matching profile whose `user` holds no
  `isAdmin` key
- **WHEN** the page opens while the server is unreachable
- **THEN** the page signs in with that profile
- **AND** the signed-in user reports `isAdmin` `false`

#### Scenario: A non-boolean admin flag makes the profile malformed

- **GIVEN** a stored token and a matching profile whose `user` holds `isAdmin`
  `"yes"`
- **WHEN** the page opens while the server is unreachable
- **THEN** the page plays as a guest
- **AND** no settings cache entry is read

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

### Requirement: The browser carries the admin flag without a visible control

`AuthUser` in `apps/pentix-web/src/api/auth.ts` SHALL include the boolean
`isAdmin`. The client SHALL copy that value from the register, login, and session
answers into the signed-in user and into the cached profile. No component SHALL
render the flag. The header, the authentication dialog, and the game screen SHALL
show the same elements for an admin user and for a non-admin user. No style and
no text SHALL name the flag.

#### Scenario: A sign-in keeps the admin flag

- **GIVEN** a register, login, or session answer whose `user` holds `isAdmin`
  `true`
- **WHEN** the client accepts that answer
- **THEN** the signed-in user reports `isAdmin` `true`
- **AND** the cached profile reports `isAdmin` `true`

#### Scenario: An admin page shows no admin control

- **GIVEN** a page signed in as a user with `isAdmin` `true`
- **WHEN** the page renders
- **THEN** the header shows the user name and `Log out` only
- **AND** no element of the page carries an admin label or an admin class

