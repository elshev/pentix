## ADDED Requirements

### Requirement: Shared compact codecs encode a timestamp

`pentix-core` SHALL export `encodeTimestamp` and `decodeTimestamp`.

`encodeTimestamp` SHALL return standard base64 of the `6` bytes of a Unix
millisecond count, most significant byte first. `decodeTimestamp` SHALL return
that integer count. The byte form SHALL cover `0` to `281474976710655`
milliseconds.

Both functions SHALL use the standard base64 alphabet and the `=` padding, and
neither SHALL need the Node `Buffer` type.

`encodeTimestamp` SHALL reject a value that is not an integer from `0` to
`281474976710655`. `decodeTimestamp` SHALL reject a value that does not decode
to `6` bytes, and a value outside the base64 alphabet. A rejection SHALL throw
an `Error` that names the rejected value.

#### Scenario: A timestamp round-trips its milliseconds

- **GIVEN** the Unix millisecond count `1795946400000`
- **WHEN** the codec encodes the count and decodes the value
- **THEN** the value is `AaImv0kA`
- **AND** the value holds `8` characters
- **AND** the decoded count is `1795946400000`

#### Scenario: The decoder rejects a value of the wrong byte count

- **GIVEN** the value `AAAA`, which decodes to `3` bytes
- **WHEN** `decodeTimestamp` reads it
- **THEN** it throws an `Error` that names `AAAA`
- **AND** the message states the expected byte count

#### Scenario: The encoder rejects a timestamp outside the range

- **GIVEN** the counts `-1`, `281474976710656`, and `1.5`
- **WHEN** `encodeTimestamp` reads each count
- **THEN** each call throws an `Error` that names the rejected count

#### Scenario: The decoder rejects a character outside the alphabet

- **GIVEN** a timestamp value with one `-` character
- **WHEN** `decodeTimestamp` reads it
- **THEN** it throws an `Error` that names the rejected character
