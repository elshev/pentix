## ADDED Requirements

### Requirement: The document documents the settings update time
The `UserSettingsResponse` schema of both settings operations SHALL document a required `updated` field beside `settings`. The field SHALL be a string in the UTC date form for a stored document with an update time. It SHALL accept `null` for a user with no stored row or a row written before the column. The replace request body SHALL NOT carry an `updated` field, because the server clock owns the value.

#### Scenario: The documented settings answer carries the update time

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the document
- **THEN** the `UserSettingsResponse` schema lists `settings` and `updated`
- **AND** the `updated` field is required
- **AND** its type accepts a UTC date string and `null`
- **AND** both settings operations use that schema for their `200` answer

#### Scenario: The replace body carries no update time

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads the replace operation of the document
- **THEN** its request body lists `settings` only
- **AND** it lists no `updated` field
