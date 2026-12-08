## MODIFIED Requirements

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
