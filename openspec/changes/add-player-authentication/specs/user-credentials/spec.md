## ADDED Requirements

### Requirement: A password credential is a salted scrypt hash

The server SHALL store a user password only as a salted `scrypt` hash in
`users.password_hash`. The stored value SHALL hold the form
`scrypt$<N>$<r>$<p>$<salt>$<key>`, where `N` is `16384`, `r` is `8`, and `p` is
`1`. The salt SHALL hold `16` random bytes, the key SHALL hold `64` bytes, and
both values SHALL be base64url. Every new hash SHALL carry a new random salt.

`createPasswordHash(password)` in `apps/pentix-server/src/credentials.ts` SHALL
build that value. `verifyPassword(password, storedHash)` SHALL parse the value,
hash the password with the stored salt and parameters, and compare with
`timingSafeEqual`. A stored value outside the form, with another parameter, or
with a wrong key length SHALL fail the check. The check SHALL return a boolean
and SHALL NOT throw to its caller. A user without a stored hash SHALL fail the
check for every password.

#### Scenario: Two hashes of one password differ

- **GIVEN** the password `correct horse battery`
- **WHEN** the server hashes it twice with `createPasswordHash`
- **THEN** the two stored values differ
- **AND** each value starts with `scrypt$16384$8$1$`
- **AND** the salt part of each value holds `22` base64url characters

#### Scenario: The right password passes the check

- **GIVEN** a stored hash of the password `correct horse battery`
- **WHEN** `verifyPassword` runs with that password and that hash
- **THEN** it returns `true`

#### Scenario: Another password fails the check

- **GIVEN** a stored hash of the password `correct horse battery`
- **WHEN** `verifyPassword` runs with `correct horse batterY`
- **THEN** it returns `false`

#### Scenario: A malformed stored value answers false

- **GIVEN** a stored value of `plain-text`, `scrypt$1$2$3`, or `scrypt$16384$8$1$`
- **WHEN** `verifyPassword` runs with any password
- **THEN** it returns `false`
- **AND** it throws no error

#### Scenario: A missing credential fails every password

- **GIVEN** a retained user without a `password_hash`
- **WHEN** a login sends any password for that user
- **THEN** the check fails

### Requirement: A password obeys the register and login bounds

The register body SHALL accept a password of `8` to `256` characters, and a
register body outside that range SHALL answer `400 Bad Request`. The login body
SHALL accept a password of `1` to `256` characters, because the login compares a
stored value and does not set the policy. A login body over `256` characters
SHALL answer `400 Bad Request`, and a shorter one SHALL reach the check and
answer `401 Unauthorized` when it does not match. The server SHALL NOT trim the
password and SHALL NOT change its case. The server SHALL apply no composition
rule, so a long lowercase phrase is valid.

A register body outside the rule SHALL create no user, no credential, and no
token.

#### Scenario: The server refuses a short password

- **GIVEN** a register body with the password `short`
- **WHEN** the client sends the body
- **THEN** the response status is `400`
- **AND** the server stores no user

#### Scenario: The server accepts an eight-character password

- **GIVEN** a register body with the password `12345678`
- **WHEN** the client sends the body
- **THEN** the response status is `201`

#### Scenario: Spaces belong to the password

- **GIVEN** a register body with the password `pass word 1` and a login body with
  the password `pass word 1`
- **WHEN** the player registers and then logs in
- **THEN** the login answer is `200`

#### Scenario: The server refuses a 257-character password

- **GIVEN** a register body whose password holds `257` characters
- **WHEN** the client sends the body
- **THEN** the response status is `400`

#### Scenario: A short login password reaches the check

- **GIVEN** a registered user named `Ada`
- **WHEN** a client sends a login for `Ada` with the password `short`
- **THEN** the response status is `401`
- **AND** the message is `Name or password is incorrect.`

#### Scenario: A long login password fails the body

- **GIVEN** a login body whose password holds `257` characters
- **WHEN** the client sends the body
- **THEN** the response status is `400`
- **AND** the message names the password field

### Requirement: A credential never leaves the server

No API response SHALL carry `password_hash`, `passwordHash`, or a password value.
The user JSON of every operation SHALL hold only `id`, `name`, `type`, and the
optional `engineId`. No log record and no error message SHALL carry the password,
the stored hash, or a token value.

#### Scenario: The register answer carries no secret

- **GIVEN** a register body with the password `correct horse battery`
- **WHEN** the client reads the `201` answer
- **THEN** its body holds `token`, `expiresAt`, and `user`
- **AND** no field holds the password or the stored hash

#### Scenario: The user read carries no credential

- **GIVEN** a registered user
- **WHEN** a client sends `GET /v1/users/{id}`
- **THEN** the body holds `id`, `name`, and `type`
- **AND** it holds no `password_hash` field

#### Scenario: A failed login writes no secret

- **GIVEN** a login body with the password `wrong password`
- **WHEN** the server answers `401` and writes its record
- **THEN** the record holds no password and no stored hash
