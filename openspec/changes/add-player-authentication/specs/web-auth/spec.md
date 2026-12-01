## ADDED Requirements

### Requirement: The header carries the authentication controls

`apps/pentix-web/src/App.tsx` SHALL render the PENTIX wordmark and the
authentication controls in one `header` element. While the page holds no valid
token, the controls SHALL show one `Log in` button. While the page holds a valid
token, the controls SHALL show the user name and one `Log out` button. The header
SHALL hold no other control.

The `Log in` button SHALL carry the primary button style of the header, and the
`Log out` button SHALL carry the secondary style. While a stored token is under
check, the header SHALL show the guest controls, and the `Log in` button SHALL
stay disabled until the check ends.

A press of `Log in` SHALL open the authentication dialog in login mode. A press
of `Log out` SHALL send one `POST <origin>/v1/auth/logout`, delete the stored
token, and show the guest controls. A failed logout SHALL delete the stored token
and show the guest controls as well, so the player can always leave.

#### Scenario: A guest sees one login button

- **GIVEN** a page with no stored token
- **WHEN** the page renders the header
- **THEN** the header shows one `Log in` button
- **AND** it shows no `Register` button
- **AND** it shows no `Log out` button

#### Scenario: The login button carries the primary style

- **GIVEN** a page with no stored token
- **WHEN** the header renders
- **THEN** the `Log in` button carries the class `auth__button`
- **AND** it carries no `auth__button--secondary` class

#### Scenario: The login button waits for a stored token

- **GIVEN** a page whose stored token is still under check
- **WHEN** the header renders
- **THEN** the `Log in` button carries the `disabled` attribute
- **AND** a press sends no request

#### Scenario: A signed-in player sees the name

- **GIVEN** a page with a valid token for the user `Ada`
- **WHEN** the header renders
- **THEN** it shows `Ada` and `Log out`
- **AND** it shows no `Log in` button

#### Scenario: Logout returns the guest header

- **GIVEN** a signed-in page
- **WHEN** the player presses `Log out`
- **THEN** the client sends one `POST /v1/auth/logout` with the token
- **AND** `localStorage` holds no token
- **AND** the header shows one `Log in` button

### Requirement: One dialog registers, logs in, and reports a failure

The dialog SHALL hold one name field, one password field, one submit button, one
cancel button, and one paragraph with `role="alert"`. The name field SHALL carry
`autoComplete="username"`. The password field SHALL carry the type `password`
and the `autoComplete` value `new-password` in register mode or `current-password`
in login mode. The submit button SHALL read `Create account` in register mode and
`Log in` in login mode. The dialog SHALL carry one switch that changes the mode
and keeps the typed name. The label that opens the register form SHALL render at
`1.2` times the font size of the label that opens the login form.

A submit SHALL send one request to `/v1/auth/register` or `/v1/auth/login` with
the typed name and password. A `2xx` answer SHALL store the token, close the
dialog, and show the signed-in header. A `400`, `401`, `409`, or `429` answer
SHALL keep the dialog open and SHALL put the server message in the alert
paragraph. The client SHALL send no request while a field is empty.

`Escape` and the cancel button SHALL close the dialog and SHALL send no request.
Focus SHALL move into the name field when the dialog opens.

#### Scenario: A register fills the header

- **GIVEN** an open register dialog
- **WHEN** the player types `Ada` and `correct horse` and presses `Create account`
- **THEN** the client sends one `POST /v1/auth/register`
- **AND** its body holds `name` `Ada` and `password` `correct horse`
- **AND** a `201` answer closes the dialog
- **AND** `localStorage` holds `pentix.auth.token`
- **AND** the header shows `Ada`

#### Scenario: A wrong password keeps the dialog open

- **GIVEN** an open login dialog
- **WHEN** the server answers `401` with `Name or password is incorrect.`
- **THEN** the dialog stays open
- **AND** its alert paragraph reads `Name or password is incorrect.`
- **AND** `localStorage` holds no token

#### Scenario: A taken name reports the conflict

- **GIVEN** an open register dialog with a name that exists
- **WHEN** the server answers `409`
- **THEN** the dialog stays open
- **AND** the alert paragraph names the taken name

#### Scenario: A throttle answer reports the wait

- **GIVEN** an open login dialog
- **WHEN** the server answers `429` with `Too many login attempts. Try again later.`
- **THEN** the dialog stays open
- **AND** the alert paragraph holds that message

#### Scenario: An empty field sends nothing

- **GIVEN** an open dialog with an empty password field
- **WHEN** the player presses the submit button
- **THEN** the client sends no request
- **AND** the dialog stays open

#### Scenario: Escape closes the dialog

- **GIVEN** an open dialog
- **WHEN** the player presses `Escape`
- **THEN** the dialog closes
- **AND** the client sends no request

#### Scenario: The register switch reads larger than the login switch

- **GIVEN** an open login dialog
- **WHEN** the client reads the computed font size of its `Register` switch
- **THEN** that size is `1.2` times the size of the `Log in` switch of the
  register form
- **AND** the `Register` switch keeps the underline of a link

### Requirement: A stored token restores the player on load

The page SHALL read the key `pentix.auth.token` from `localStorage` once at start.
With no stored value, the page SHALL show the guest controls and SHALL send no
authentication request. With a stored value, the page SHALL send one
`GET <origin>/v1/auth/session` with that token.

A `200` answer SHALL sign the player in and SHALL show the name of the answer. A
`401` answer SHALL delete the stored token and SHALL show the guest controls. A
network failure SHALL keep the stored token and SHALL show the guest controls
until the next load. The page SHALL send no second session read during one page
life.

#### Scenario: A reload keeps the player signed in

- **GIVEN** a stored token that the server answers with `200`
- **WHEN** the page loads
- **THEN** the page sends one `GET /v1/auth/session`
- **AND** the header shows the name of the answer
- **AND** it shows no `Register` button

#### Scenario: A rejected token leaves the page a guest

- **GIVEN** a stored token that the server answers with `401`
- **WHEN** the page loads
- **THEN** `localStorage` holds no token
- **AND** the header shows one `Log in` button

#### Scenario: An offline start keeps the token

- **GIVEN** a stored token and a server that cannot be reached
- **WHEN** the page loads
- **THEN** `localStorage` keeps the token
- **AND** the header shows one `Log in` button
- **AND** the client writes one `warn` record

#### Scenario: A guest load sends no request

- **GIVEN** an empty `localStorage`
- **WHEN** the page loads
- **THEN** the client sends no `/v1/auth` request
- **AND** the header shows one `Log in` button

### Requirement: A guest plays and writes no record

The page SHALL allow every play mode without a token. The client SHALL send no
`POST /v1/session-imports` while the page holds no valid token. A finished guest game
SHALL therefore add no high-score row. The game-over overlay SHALL show the text
`Sign in to save your score` and one `Log in` button for a guest. The button
SHALL open the login dialog.

A finished game of a signed-in player SHALL send one import with the token in the
`Authorization` header, and its body SHALL carry no `name`. A `401` answer SHALL
delete the stored token, show the guest header, and keep the page usable.

#### Scenario: A guest game sends no import

- **GIVEN** a guest page and a player session that reaches `game-over`
- **THEN** the client sends no `POST /v1/session-imports`
- **AND** the server holds no high-score row for that session
- **AND** the overlay shows `Sign in to save your score`

#### Scenario: A signed-in game sends the token

- **GIVEN** a page with a valid token
- **WHEN** a player session reaches `game-over`
- **THEN** the client sends one `POST /v1/session-imports`
- **AND** the request carries `Authorization: Bearer <token>`
- **AND** its body holds `openingLevel`, `pieceIds`, and `pieces`
- **AND** its body holds no `name`

#### Scenario: A rejected token returns the page to guest

- **GIVEN** a page with a token that the import answers with `401`
- **WHEN** the game ends
- **THEN** `localStorage` holds no token
- **AND** the header shows one `Log in` button
- **AND** the game-over screen stays usable

#### Scenario: The sign-in prompt opens the dialog

- **GIVEN** a finished guest game
- **WHEN** the player presses the `Log in` button of the overlay
- **THEN** the login dialog opens

### Requirement: The register form asks for the password twice

The register form SHALL hold a second password field with the visible label
`Repeat password`. The field SHALL carry the type `password` and the
`autoComplete` value `new-password`. The login form SHALL hold no such field.

The client SHALL send no request when the second value differs from the first.
It SHALL show `Passwords do not match.` in its alert paragraph instead, and it
SHALL keep the dialog open. An edit of either password field SHALL clear that
message. A mode switch SHALL clear the second field and the message.

#### Scenario: Two equal passwords send one request

- **GIVEN** an open register dialog with `Ada`, `correct horse`, and
  `correct horse` in the repeat field
- **WHEN** the player submits the form
- **THEN** the client sends one `POST /v1/auth/register`
- **AND** the body holds `name` `Ada` and `password` `correct horse`

#### Scenario: Two different passwords send nothing

- **GIVEN** an open register dialog with `correct horse` and `correct hors`
- **WHEN** the player submits the form
- **THEN** the client sends no request
- **AND** the alert paragraph reads `Passwords do not match.`
- **AND** the dialog stays open

#### Scenario: The login form asks once

- **GIVEN** an open login dialog
- **THEN** the form holds one password field
- **AND** it holds no `Repeat password` field

#### Scenario: A mode switch clears the second password

- **GIVEN** an open register dialog with a typed repeat password
- **WHEN** the player switches to the login form and back
- **THEN** the repeat field is empty
- **AND** the alert paragraph is empty


