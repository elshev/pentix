## MODIFIED Requirements

### Requirement: Each HTTP request writes one record

`createPentixApp` SHALL register one middleware before its routes. The middleware SHALL measure the elapsed time of one request and SHALL write one record after the response exists. The record SHALL carry the message `HTTP request` and the context fields `method`, `path`, `statusCode`, `durationMs`, and `correlationId`.

The level SHALL be `error` for a status code of `500` and above, `warn` for a status code of `400` to `499`, and `info` otherwise.

`createPentixApp` SHALL write one `error` record for an unhandled error, with the error value and the context fields `method`, `path`, and `correlationId`. The response SHALL keep its `500` status and its `{ message }` body.

The `correlationId` value SHALL equal the `X-Correlation-ID` response header of that request.

#### Scenario: A successful request writes one info record

- **GIVEN** a server with a memory logger
- **WHEN** a client creates a user
- **THEN** one record carries the message `HTTP request` at level `info`
- **AND** its `method` is `POST`, its `path` is `/v1/users`, and its `statusCode` is `201`
- **AND** its `durationMs` is a non-negative number
- **AND** its `correlationId` is a non-empty string

#### Scenario: A rejected request writes one warn record

- **GIVEN** a server with a memory logger
- **WHEN** a client requests a user id that is not a UUIDv7 value
- **THEN** one request record carries level `warn`
- **AND** its `statusCode` is `400`
- **AND** its `correlationId` equals the response header value

#### Scenario: An unhandled error writes one error record

- **GIVEN** a server with a memory logger and a store that rejects one call
- **WHEN** a client sends the request that reaches that call
- **THEN** the response status is `500` with a `{ message }` body
- **AND** one record carries level `error`, the error value, the request method and path, and the request correlation id
