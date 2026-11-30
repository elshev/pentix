## ADDED Requirements

### Requirement: The document names the client log correlation header

The OpenAPI document SHALL document the optional `x-correlation-id` request header on `POST /v1/client-logs`. The header schema SHALL be a string. Its description SHALL state the accepted length and characters.

The `info.description` of the document SHALL name the correlation id and the `X-Correlation-ID` response header, so a reader knows that every response carries one value.

#### Scenario: The client log operation documents the header

- **GIVEN** a running `PentixServer`
- **WHEN** a client reads `GET /openapi.json`
- **THEN** the `POST /v1/client-logs` operation documents one optional `x-correlation-id` header parameter
- **AND** the document description names the correlation id
