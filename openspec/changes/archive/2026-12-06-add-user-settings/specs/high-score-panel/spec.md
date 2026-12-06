## MODIFIED Requirements

### Requirement: The right panel shows one of two panels

`apps/pentix-web/src/games/pentix/RightPanel.tsx` SHALL render the right column of the game screen. The column SHALL hold one toggle with two buttons, `Demo boards` and `High scores`. The toggle SHALL carry the accessible name `Right panel`. Each button SHALL carry `aria-pressed` with its selected state.

The column SHALL show exactly one panel body at a time. The default selection SHALL be `High scores`. The selected body SHALL carry no `hidden` attribute. The other body SHALL carry `hidden`, so it takes no space, no pointer event, no focus, and no accessibility node. Both bodies SHALL stay mounted, so a timer and a component state survive a selection change.

The first paint SHALL therefore show the high-score table. It SHALL start its first read once the player settings state settles. The `AI` checkbox SHALL show the stored choice of the signed-in player, or off for a guest. A selection of `High scores` SHALL show the table and start one read. A selection of `Demo boards` SHALL show the rail and start no selection read.

The column SHALL keep one width for both selections. The width SHALL be `4` demo slots plus `3` rail gaps. Below `480` px it SHALL be `2` slots plus `1` gap. A selection SHALL therefore move no other part of the screen.

Each toggle button SHALL use the computed font family and the computed font size of one table entry of the high-score table. The toggle SHALL therefore read as one unit with the table below it. Each button label SHALL stay on one line at both rail widths.

A selection SHALL NOT create, replace, or reset a game session or a demo-board session.

#### Scenario: The first paint shows the high scores

- **GIVEN** a freshly loaded page
- **WHEN** the operator reads the right panel
- **THEN** the toggle holds the two buttons `Demo boards` and `High scores`
- **AND** `High scores` carries `aria-pressed` `true`
- **AND** the table body carries no `hidden` attribute
- **AND** the rail body carries `hidden`
- **AND** the table starts one high-score read after the settings state settles

#### Scenario: A signed-in first paint uses the stored filter

- **GIVEN** a freshly loaded page whose stored settings turn `highScores.showAi` on
- **WHEN** the settings read answers and the page renders the right panel
- **THEN** the `AI` checkbox is on
- **AND** the table starts one `type=both` read

#### Scenario: The high-score panel hides the rail

- **GIVEN** a running board set
- **WHEN** the operator selects `High scores`
- **THEN** the rail body carries `hidden`
- **AND** the table body carries no `hidden` attribute
- **AND** every demo-board session keeps its session id and its statistics

#### Scenario: The rail hides the table

- **GIVEN** a page that shows the high-score table
- **WHEN** the operator selects `Demo boards`
- **THEN** the table body carries `hidden`
- **AND** the rail body carries no `hidden` attribute
- **AND** every demo-board session keeps its session id and its statistics

#### Scenario: The rail returns with the same boards

- **GIVEN** a rail hidden for several gravity intervals
- **WHEN** the operator selects `Demo boards`
- **THEN** each board shows the session it had before the selection
- **AND** its statistics include the steps it applied while hidden

#### Scenario: The column keeps its width

- **GIVEN** a page wider than `480` px
- **WHEN** the operator switches the selection in both directions
- **THEN** the column width stays `4` demo slots plus `3` rail gaps
- **AND** the main board keeps its position

#### Scenario: The toggle matches the table font

- **GIVEN** a selected high-score panel with at least one row
- **WHEN** the operator compares a toggle button with a table entry
- **THEN** both show the same font family
- **AND** both show the same font size
- **AND** each button label holds one line

### Requirement: The panel reads the high-score list in one request

Each time the operator selects `High scores`, the client SHALL send one read of `GET <origin>/v1/high-scores`. The first paint with `High scores` selected SHALL send the same one read once the player settings state settles. The `type` value SHALL be `human` while the shared `AI` value is off, and `both` while it is on. The shared value SHALL be the stored choice of the signed-in player, or off for a guest. The client SHALL send one request per selection and SHALL NOT send a second request for the other type. `highScoreEndpoint(origin, type)` in `apps/pentix-web/src/api/endpoint.ts` SHALL build that URL. The origin SHALL come from `VITE_PENTIX_SERVER_ORIGIN`, and an empty value SHALL mean the page origin. That module SHALL hold the origin rule once, and `apps/pentix-web/src/logging/endpoint.ts` SHALL reuse it.

While the panel shows `Demo boards`, the client SHALL send no selection read. A stored session import SHALL still refresh the list under the rule of the refresh requirement, so a hidden panel can hold a newer answer.

Only the newest read SHALL change the panel. An answer to an older read SHALL leave the panel unchanged.

A read SHALL succeed only for a `200` response whose body carries the requested `type` and a `scores` array. Any other status, another `type`, a body that is not JSON, or one entry outside the row rule SHALL fail the whole read. A failed read SHALL send no further request by itself, and the next selection SHALL try again.

#### Scenario: The first paint sends one human request

- **GIVEN** a freshly loaded page with no stored settings or with
  `highScores.showAi` off
- **WHEN** the settings state settles and the page renders the right panel
- **THEN** the client sends one `GET <origin>/v1/high-scores?type=human`
- **AND** it sends no second request for the other type

#### Scenario: A stored AI choice sends one both request

- **GIVEN** a freshly loaded page whose stored settings turn `highScores.showAi` on
- **WHEN** the settings state settles and the page renders the right panel
- **THEN** the client sends one `GET <origin>/v1/high-scores?type=both`
- **AND** it sends no `type=human` request

#### Scenario: The unchecked box sends one human request

- **GIVEN** a loaded page with the rail selected and the `AI` checkbox off
- **WHEN** the operator selects `High scores`
- **THEN** the client sends one `GET <origin>/v1/high-scores?type=human`
- **AND** it sends no second request
- **AND** a second selection of `High scores` sends one more request

#### Scenario: The checked box sends one both request

- **GIVEN** a loaded page with the `AI` checkbox on
- **WHEN** the operator selects `High scores`
- **THEN** the client sends one `GET <origin>/v1/high-scores?type=both`
- **AND** it sends no `type=ai` request

#### Scenario: The rail sends no selection read

- **GIVEN** a loaded page with the rail selected
- **WHEN** the operator plays a game with the rail selected
- **THEN** the selection sends no high-score request
- **AND** only a stored session import can refresh the hidden list

#### Scenario: The endpoint follows the configured origin

- **GIVEN** a build with `VITE_PENTIX_SERVER_ORIGIN` set to `http://127.0.0.1:3100`
- **WHEN** a caller builds the endpoint with the type `human` and with the type `both`
- **THEN** the human endpoint is `http://127.0.0.1:3100/v1/high-scores?type=human`
- **AND** the both endpoint is `http://127.0.0.1:3100/v1/high-scores?type=both`

#### Scenario: An empty origin keeps the page origin

- **GIVEN** a build with no `VITE_PENTIX_SERVER_ORIGIN` value
- **WHEN** a caller builds the human endpoint
- **THEN** the endpoint starts with `/v1/high-scores?type=human`

#### Scenario: A bad status fails the read

- **GIVEN** a server that answers `400` to the high-score read
- **WHEN** the operator selects `High scores`
- **THEN** the panel reports a failure
- **AND** it shows no row from that answer

#### Scenario: Another type fails the read

- **GIVEN** a read of `type=human` and an answer whose body carries `type` `both`
- **WHEN** the client reads that body
- **THEN** the read fails

#### Scenario: A late answer changes nothing

- **GIVEN** a read in flight and a newer read that already answered
- **WHEN** the older read answers
- **THEN** the panel keeps the rows of the newer read

### Requirement: The AI checkbox adds the AI table

The high-score panel SHALL hold one checkbox with the visible label `AI`. The checkbox SHALL carry the accessible name `AI`, and it SHALL show the shared `showAiScores` value. That value SHALL be the stored `highScores.showAi` choice of the signed-in player, or off for a guest and before the settings state settles. It SHALL be the only filter control of the panel. The `...` button of a row SHALL be a row action, not a filter control.

While the checkbox is off, the read SHALL ask for `type=human` and the table SHALL hold human rows only. While the checkbox is on, the read SHALL ask for `type=both`. The table SHALL then hold the human rows and the AI rows of that one answer.

A change of the panel checkbox SHALL start one new read with the new `type` value. It SHALL write the new value to the signed-in player's settings document. A change of the dialog checkbox SHALL filter the cached rows and SHALL send no high-score request. It SHALL write the new value to the same settings document. The checkbox state SHALL survive a switch to `Demo boards` and a switch back. A guest SHALL keep the state for the page life and SHALL send no settings request.

#### Scenario: The unchecked box shows human rows only

- **GIVEN** a server whose human table holds two rows and whose AI table holds three rows
- **WHEN** the operator selects `High scores` with the checkbox off
- **THEN** the table holds the two human rows
- **AND** it holds no AI row

#### Scenario: The checked box shows both tables

- **GIVEN** the same server with the checkbox on
- **WHEN** the operator selects `High scores`
- **THEN** the table holds the human rows and the AI rows of the one answer
- **AND** each row marks its own type

#### Scenario: The checkbox starts a new read

- **GIVEN** a selected high-score panel with the checkbox off and human rows held
- **WHEN** the operator selects `AI`
- **THEN** the client sends one `type=both` request
- **AND** the panel shows its loading state until that answer arrives

#### Scenario: A checkbox change is stored

- **GIVEN** a signed-in player whose settings read answered
- **WHEN** the operator turns the `AI` checkbox on
- **THEN** the client sends one settings replace with `showAi` `true`
- **AND** a later page load shows the checkbox on

#### Scenario: A guest checkbox change stays local

- **GIVEN** a guest page
- **WHEN** the operator turns the `AI` checkbox on
- **THEN** the client sends no settings request
- **AND** the panel shows both tables for the page life

#### Scenario: The checkbox survives a panel switch

- **GIVEN** a high-score panel whose checkbox is on
- **WHEN** the operator selects `Demo boards` and then `High scores`
- **THEN** the checkbox is still on
- **AND** the new read asks for `type=both`
