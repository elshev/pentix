## MODIFIED Requirements

### Requirement: The credential fields carry password-manager metadata
`apps/pentix-web/src/auth/authForm.ts` SHALL export one field-metadata value that `apps/pentix-web/src/auth/AuthDialog.tsx` uses for both the login and the register form. The name field SHALL carry `id` `auth-name`, `name` `username`, and `autoComplete` `username`. The password field SHALL carry `id` `auth-password`, `name` `password`, and `autoComplete` `current-password` in login mode or `new-password` in register mode. Each label SHALL be associated with its field through `htmlFor` and the matching `id`. The name field SHALL keep the initial focus of the dialog. The form SHALL keep its current submit, mismatch, and busy rules. The page SHALL store the auth token, the last accepted user profile, and the user settings cache. It SHALL store no password or repeat-password value in `localStorage`, `sessionStorage`, or a log.

#### Scenario: The login form carries the sign-in metadata

- **GIVEN** an open login dialog
- **WHEN** a password manager reads the form
- **THEN** the name field carries `name` `username`, `id` `auth-name`, and `autoComplete` `username`
- **AND** the password field carries `name` `password`, `id` `auth-password`, and `autoComplete` `current-password`
- **AND** each label names its field through `htmlFor`
- **AND** focus starts in the name field

#### Scenario: The register form carries the new-password metadata

- **GIVEN** an open register dialog
- **WHEN** a password manager reads the form
- **THEN** the name field carries `autoComplete` `username`
- **AND** the password field carries `autoComplete` `new-password`
- **AND** the two fields keep the same ids and names as the login form

#### Scenario: The app stores no credential value

- **GIVEN** a player who submits either form
- **WHEN** the request finishes
- **THEN** no password or repeat-password value appears in storage or a log record
- **AND** the stored auth token, user profile, and settings cache carry no password field

#### Scenario: The page may store the profile and the settings cache

- **GIVEN** a signed-in player who changes a setting
- **WHEN** the browser storage is read
- **THEN** it may hold `pentix.auth.token`, `pentix.auth.profile`, and
  `pentix.settings.<userId>`
- **AND** it holds no other credential value
