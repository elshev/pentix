# auth-form-autofill Specification

## Purpose
TBD - created by archiving change improve-high-score-ux. Update Purpose after archive.
## Requirements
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

### Requirement: The repeat-password field is ignored by password managers

The register form SHALL render a repeat-password field with `id` `auth-password-confirmation`, `name` `passwordConfirmation`, and `autoComplete` `off`. The field SHALL also carry `data-1p-ignore`, `data-bwignore`, `data-lpignore` with the value `true`, and `data-protonpass-ignore`. The login form SHALL hold no repeat-password field.

A password manager SHALL therefore fill the name and password fields while leaving the repeat-password field empty. The repeat field SHALL keep its local mismatch rule and SHALL still gate the submit.

#### Scenario: The repeat field opts out of autofill

- **GIVEN** an open register dialog
- **WHEN** a password manager fills the name and password fields
- **THEN** the repeat-password field stays empty
- **AND** it carries `autoComplete` `off` and the four ignore attributes

#### Scenario: The login form has no repeat field

- **GIVEN** an open login dialog
- **WHEN** the form renders
- **THEN** it holds no `passwordConfirmation` field
- **AND** it holds no element with the id `auth-password-confirmation`

#### Scenario: The repeat field still gates the submit

- **GIVEN** an open register dialog with a filled name and password
- **WHEN** the player presses the submit button with an empty repeat field
- **THEN** the client sends no request
- **AND** the dialog stays open

