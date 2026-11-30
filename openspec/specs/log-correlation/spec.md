# log-correlation Specification

## Purpose
TBD - created by archiving change extend-client-logging. Update Purpose after archive.
## Requirements
### Requirement: The shared contract names the correlation header and its accept rule

`packages/pentix-core/src/correlation.ts` SHALL define `CORRELATION_ID_HEADER` as `x-correlation-id` and `CORRELATION_ID_MAX_LENGTH` as `64`. It SHALL define `normalizeCorrelationId(value)` and return the trimmed value or `undefined`.

The function SHALL return `undefined` for a value that is absent, empty after the trim, longer than `64` characters, or outside the pattern `^[A-Za-z0-9._-]+$`. It SHALL return the trimmed value otherwise.

The module SHALL export the two constants and the function through `packages/pentix-core/src/index.ts`.

#### Scenario: One valid value passes the rule

- **GIVEN** the value `0192f4c1-8f3a-7c2b-9d10-5a6b7c8d9e0f`
- **WHEN** a caller normalizes it
- **THEN** the result is that value

#### Scenario: Padding leaves the accepted value

- **GIVEN** the value `  abc-123  `
- **WHEN** a caller normalizes it
- **THEN** the result is `abc-123`

#### Scenario: A value outside the pattern fails the rule

- **GIVEN** the value `abc 123`
- **WHEN** a caller normalizes it
- **THEN** the result is `undefined`

#### Scenario: A value over the length cap fails the rule

- **GIVEN** a value of `65` letters
- **WHEN** a caller normalizes it
- **THEN** the result is `undefined`

### Requirement: The server assigns and echoes one correlation id per request

`createPentixApp` SHALL register one correlation middleware before its routes and before its request record middleware.

The middleware SHALL read the `x-correlation-id` request header and SHALL normalize the value with `normalizeCorrelationId`. It SHALL use the normalized value, or one `v7()` value from the `uuid` package when the header is absent or invalid. It SHALL write the value to the `X-Correlation-ID` response header before the next handler runs, and it SHALL store the value on the request context under `correlationId`.

Every response SHALL carry the header, including a `200` answer, a `201` answer, a `202` answer, a `400` answer, a `404` answer, and a `500` answer. A response SHALL NOT fail because of a malformed incoming header.

#### Scenario: The server echoes a valid header value

- **GIVEN** a running server
- **WHEN** a client sends one request with `X-Correlation-ID: 0192f4c1-8f3a-7c2b-9d10-5a6b7c8d9e0f`
- **THEN** the response header `X-Correlation-ID` carries that value

#### Scenario: A request without the header receives one

- **GIVEN** a running server
- **WHEN** a client sends one request without the header
- **THEN** the response carries an `X-Correlation-ID` value of `1` to `64` accepted characters

#### Scenario: The server replaces a malformed header value

- **GIVEN** a running server
- **WHEN** a client sends one request with `X-Correlation-ID: bad value!`
- **THEN** the status code is the status the request would receive without the header
- **AND** the response carries an `X-Correlation-ID` value outside the malformed input

#### Scenario: A server failure keeps the header

- **GIVEN** a running server whose store rejects one write
- **WHEN** a client sends the request that reaches that write
- **THEN** the status is `500`
- **AND** the response carries the `X-Correlation-ID` value of the request

### Requirement: Every server record carries the request correlation id

The request record of `createPentixApp` SHALL carry the context field `correlationId` with the value of the request context.

The unhandled error record of `createPentixApp` SHALL carry the same field.

Both records SHALL carry the same value as the `X-Correlation-ID` response header of that request.

#### Scenario: A request record carries the echoed id

- **GIVEN** a server with a memory logger
- **WHEN** a client sends one request with `X-Correlation-ID: 0192f4c1-8f3a-7c2b-9d10-5a6b7c8d9e0f`
- **THEN** the request record carries `correlationId` `0192f4c1-8f3a-7c2b-9d10-5a6b7c8d9e0f`
- **AND** the response header carries the same value

#### Scenario: An unhandled error record carries the request id

- **GIVEN** a server with a memory logger and a store that rejects one call
- **WHEN** a client sends the request that reaches that call with `X-Correlation-ID: run-42`
- **THEN** the error record carries `correlationId` `run-42`

