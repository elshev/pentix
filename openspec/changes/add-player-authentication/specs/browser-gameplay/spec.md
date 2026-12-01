## ADDED Requirements

### Requirement: A text field keeps the game keys

The global game key listener SHALL ignore every key event whose target is a text
entry control. That covers an `input`, a `textarea`, a `select`, and an element
with `isContentEditable`. The listener SHALL therefore call no `preventDefault`
for such an event, and it SHALL dispatch no game action. A digit, a letter, a
space, an arrow, and `Enter` SHALL therefore reach the field as typed text.

A key event outside a text entry control SHALL keep its current mapping.

`isTextEntryTarget(tagName, isContentEditable)` in
`apps/pentix-web/src/engine/keyMap.ts` SHALL hold that rule, and
`useKeyboardControls` SHALL apply it before it maps a key.

#### Scenario: A digit reaches the password field

- **GIVEN** the authentication dialog is open with the password field focused
- **WHEN** the player types `12345678`
- **THEN** the field holds `12345678`
- **AND** the starting level of the demo does not change

#### Scenario: A letter reaches the name field

- **GIVEN** the register dialog is open with the name field focused
- **WHEN** the player types `Radar`
- **THEN** the field holds `Radar`
- **AND** the game does not pause, restart, or start

#### Scenario: Enter submits the form

- **GIVEN** an open login dialog with a name and a password
- **WHEN** the player presses `Enter` in a field
- **THEN** the form submits its one request
- **AND** no game starts

#### Scenario: A key outside a field still plays

- **GIVEN** a playing game with no dialog open and no field focused
- **WHEN** the player presses `ArrowLeft`
- **THEN** the active piece moves left
