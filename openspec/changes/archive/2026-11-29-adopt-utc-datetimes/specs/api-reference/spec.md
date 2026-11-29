## ADDED Requirements

### Requirement: The document states the UTC date form

Every `achievedAt` field in the OpenAPI document SHALL hold the
`UTC_DATE_PATTERN` pattern and a description that states the UTC date string
form. `UtcDateSchema` SHALL define that field once, and the list entry, the
high-score detail, and the replay schemas SHALL reuse it. The document SHALL NOT
state a date form that the server accepts and the high-score reader rejects.

#### Scenario: The three date fields carry the pattern

- **GIVEN** a running server
- **WHEN** a client reads `/openapi.json`
- **THEN** each `achievedAt` field holds the UTC date pattern
- **AND** each description names the form `YYYY-MM-DDTHH:mm:ss.sssZ`

#### Scenario: A local date fails the schema

- **GIVEN** a response body whose `achievedAt` is `2026-11-29T10:00:00`
- **WHEN** the test suite validates the body against the published schema
- **THEN** the validation fails
- **AND** the failure names the `achievedAt` field
