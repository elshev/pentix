## ADDED Requirements

### Requirement: The browser logger reports a failed delivery to one optional sink

`BrowserLoggerOptions` SHALL accept an optional `onDeliveryFailure` sink. The sink SHALL receive the failure reason as `unknown`. The reason SHALL be `false` when the send function rejects the batch, and the caught value when the send function throws.

The logger SHALL call the sink once for the life of the logger instance, at the first failed flush, after it writes the console warning. A successful flush SHALL NOT call the sink.

A sink throw SHALL NOT reach the caller, and the logger SHALL keep its current delivery behavior.

#### Scenario: The first failed flush calls the sink once

- **GIVEN** a browser logger with one `onDeliveryFailure` sink and a `send` function that answers `false`
- **WHEN** a caller writes one record and flushes
- **THEN** the sink receives one call with the reason `false`
- **AND** the stub console receives one warning

#### Scenario: A second failure calls no second time

- **GIVEN** a browser logger with one `onDeliveryFailure` sink and a `send` function that answers `false`
- **WHEN** a caller fails two flushes
- **THEN** the sink receives one call

#### Scenario: A successful flush calls no sink

- **GIVEN** a browser logger with one `onDeliveryFailure` sink and a `send` function that answers `true`
- **WHEN** a caller writes one record and flushes
- **THEN** the sink receives no call

#### Scenario: A throwing sink keeps the page running

- **GIVEN** a browser logger whose sink throws and whose `send` function throws
- **WHEN** a caller writes one record and flushes
- **THEN** `flush()` resolves
- **AND** the buffer holds no record
