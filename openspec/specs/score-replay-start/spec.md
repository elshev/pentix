# score-replay-start Specification

## Purpose
TBD - created by archiving change replay-high-score-games. Update Purpose after archive.
## Requirements
### Requirement: The replay read names the game of one stored row

`apps/pentix-web/src/games/pentix/useReplayStart.ts` SHALL start one replay for one
stored row. The start SHALL send one `GET <origin>/v1/high-scores/<sessionId>/replay`
request. `replayTargetEndpoint(origin, sessionId)` in
`apps/pentix-web/src/api/endpoint.ts` SHALL build that URL, and that module SHALL
keep the origin rule.

The read SHALL succeed only for a `200` response whose body carries `sessionId` and
`game`, with the optional `level`. `game` SHALL carry the compact game form.
`decodeReplayTarget` in `apps/pentix-web/src/api/replayTarget.ts` SHALL decode
`game.cells` through `decodeBoardCells` and `game.pieceIds` through
`decodePieceIds`, and it SHALL build one `ReplayTarget` that holds the server
`gameId`, the `PentixGame`, and the optional `level`.

A status other than `200` SHALL fail the whole read. A body that is not JSON SHALL
fail it too. An absent or empty `sessionId`, a `level` outside `0` to `9`, and a
cell or a piece id outside the catalog SHALL fail it as well. Only the newest read
SHALL change the start. A failure SHALL
write one `warn` record `Replay load failed` with the context keys `endpoint` and
`sessionId`, and it SHALL show the failed overlay. A good read SHALL write no
record.

#### Scenario: One row answers its game

- **GIVEN** a hydrated `pentix-core` build and a stored row of session `S`
- **WHEN** the player starts the replay of `S`
- **THEN** the client sends one `GET <origin>/v1/high-scores/S/replay`
- **AND** the target holds the `gameId` and the `PentixGame` of that body
- **AND** it holds the `level` of the body

#### Scenario: A bad status fails the read

- **GIVEN** a server that answers `404` to the replay read
- **WHEN** the player starts the replay
- **THEN** the overlay reports a failure
- **AND** no game starts

#### Scenario: A bad cell fails the read

- **GIVEN** a body whose `game.cells` does not decode at the stored size
- **WHEN** the client decodes the body
- **THEN** the read fails
- **AND** one record carries level `warn` and `Replay load failed`

#### Scenario: A late answer changes nothing

- **GIVEN** two starts in flight where the newer one already answered
- **WHEN** the older read answers
- **THEN** the overlay shows the newer target
- **AND** the older target starts no game

### Requirement: One overlay joins the load and the prepare delay

`ReplayOverlay` in `apps/pentix-web/src/games/pentix/ReplayOverlay.tsx` SHALL cover
the board area of the stage from the press of `Play` until the game starts. It
SHALL cover that area as the paused card and the game-over card cover it. It SHALL
carry `role` `status` and `aria-live` `polite`. Every click inside its cover SHALL
reach it, not the board.

The overlay SHALL show one of three states:

- `loading` SHALL show `Loading…` while the replay read runs.
- `countdown` SHALL show the values `3`, `2`, and `1`, one value per
  `REPLAY_COUNTDOWN_STEP_MS` (`700`) milliseconds. The first value SHALL follow
  the answer of a good read at once, so the load and the prepare delay read as one
  surface.
- `failed` SHALL show `Replay unavailable.` and one `Close` button.

The game SHALL start when the countdown leaves `1`. A press of `Escape` SHALL end
the overlay and SHALL start no game. A press of `Play` during a start SHALL replace
the pending start, so one overlay serves one row. The overlay SHALL own the board
stage. No other stage overlay SHALL render while a start is pending, so the
game-over card and the paused card take no click from it. The game keys SHALL start
nothing and move nothing while a start is pending. The listener SHALL still swallow
every mapped key, so the page never scrolls under the board. The overlay SHALL
pause no game timer, and it SHALL NOT use the app-wide `LoadingOverlay`.

#### Scenario: The load shows first

- **GIVEN** a stored row and a slow replay read
- **WHEN** the player presses `Play`
- **THEN** the overlay shows `Loading…`
- **AND** no countdown value shows before the answer arrives

#### Scenario: The countdown runs from three to one

- **GIVEN** a good answer and an overlay in the countdown state
- **WHEN** each `700` ms step elapses
- **THEN** the overlay shows `3`, then `2`, then `1`
- **AND** the game starts after the step of `1`

#### Scenario: The countdown gives the player time to prepare

- **GIVEN** a replay read that answered in `20` ms
- **WHEN** the player waits without a key press
- **THEN** the countdown still runs for three `700` ms steps
- **AND** the game starts without a key press

#### Scenario: A failed read offers a close

- **GIVEN** an overlay in the failed state
- **WHEN** the player presses `Close` or `Escape`
- **THEN** the overlay ends
- **AND** the page keeps the phase it had

#### Scenario: A second press replaces the start

- **GIVEN** an overlay in the countdown state for row `S`
- **WHEN** the player presses `Play` on row `T`
- **THEN** the overlay shows `Loading…` for `T`
- **AND** no game starts for `S`

#### Scenario: The game keys start nothing during a start

- **GIVEN** a finished player game whose `Play again` card was on screen
- **WHEN** the player starts a replay and presses Space, Enter, or `R` during the countdown
- **THEN** no game starts, and no demo starts
- **AND** the countdown keeps its value until the next step
- **AND** the page does not scroll
- **AND** the replay starts when the countdown ends

#### Scenario: The stage shows one overlay only

- **GIVEN** a finished player game whose `Play again` card is on screen
- **WHEN** the player starts a replay from a stored row
- **THEN** the stage shows the replay overlay alone
- **AND** no `Play again` card renders
- **AND** the countdown runs to its end

#### Scenario: The game keeps running behind the overlay

- **GIVEN** an overlay over a running attract demo with two rail boards
- **WHEN** a gravity interval elapses
- **THEN** the main board applies its tick
- **AND** each rail board applies its tick

