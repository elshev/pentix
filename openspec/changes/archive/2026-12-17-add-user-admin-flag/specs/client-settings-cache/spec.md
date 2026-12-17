## MODIFIED Requirements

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

## ADDED Requirements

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
