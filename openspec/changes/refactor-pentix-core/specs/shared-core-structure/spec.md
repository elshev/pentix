## ADDED Requirements

### Requirement: The shared core holds each shared rule in one module

`pentix-core` SHALL hold each rule that more than one module needs in exactly one module. The standard base64 codec, the session action alphabet, and the non-empty text rule SHALL each have one owner. A module that needs one of those rules SHALL import the owner and SHALL NOT restate the rule. A new session action code SHALL need one edit, in the alphabet owner. A module SHALL NOT import a sibling module only to reach an unrelated rule.

#### Scenario: One module defines the base64 codec

- **GIVEN** the `pentix-core` sources
- **WHEN** a reader searches for the `encodeBase64` and `decodeBase64` definitions
- **THEN** one module defines both
- **AND** the board codec and the timestamp codec import that module

#### Scenario: One module defines the session action alphabet

- **GIVEN** the `pentix-core` sources
- **WHEN** a reader searches for the action code values `T`, `L`, `R`, `C`, `A`, and `H`
- **THEN** one module declares them
- **AND** the replay module and the demo modules import that module
- **AND** no module builds a second action code list

#### Scenario: One text rule rejects an empty value

- **GIVEN** a caller that validates an id, a name, or an engine id
- **WHEN** the value is empty after a trim
- **THEN** the shared validator raises an error of the form `<label> must not be empty.`
- **AND** the message names the field that the caller passed

#### Scenario: One module dispatches a session action code

- **GIVEN** a session action code and a session with its game
- **WHEN** the replay, the compact-log expansion, or the demo playback applies that code
- **THEN** all three call one dispatcher
- **AND** an unknown code raises `Unknown session action: <code>.`
