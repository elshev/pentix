# loading-overlay Specification

## Purpose
TBD - created by archiving change add-game-high-scores. Update Purpose after archive.
## Requirements
### Requirement: One loading store counts the running loads

`apps/pentix-web/src/loading/loadingStore.ts` SHALL hold one load count and one message. `beginLoading(message)` SHALL increment the count and SHALL return a stop function. The first call of a run of loads SHALL set the message, and a later call SHALL keep that message. The stop function SHALL decrement the count once, and a repeated call of the same stop function SHALL change nothing.

`subscribeLoading(listener)` SHALL register a listener and SHALL return its unsubscribe function. `loadingSnapshot()` SHALL answer an object with `isLoading` and `message`. A count of `0` SHALL answer `false` for `isLoading`, and a count above `0` SHALL answer `true`.

`LoadingOverlay` SHALL read the store through `useSyncExternalStore`, so every caller sees one state. React 19 provides that hook, and the change adds no dependency.

#### Scenario: One load shows the state

- **GIVEN** a store with no running load
- **WHEN** a caller calls `beginLoading('Loading game high scores…')`
- **THEN** `loadingSnapshot()` answers `isLoading` `true`
- **AND** its `message` is `Loading game high scores…`

#### Scenario: A second load keeps the state

- **GIVEN** one running load
- **WHEN** a second caller starts a load with another message
- **THEN** the snapshot keeps `isLoading` `true`
- **AND** its `message` stays the first message

#### Scenario: The last stop hides the state

- **GIVEN** two running loads
- **WHEN** each stop function runs once
- **THEN** `loadingSnapshot()` answers `isLoading` `false`

#### Scenario: A repeated stop changes nothing

- **GIVEN** one running load whose stop function already ran
- **WHEN** the same stop function runs again
- **THEN** the state stays hidden

### Requirement: The overlay covers the app while a load runs

`apps/pentix-web/src/loading/LoadingOverlay.tsx` SHALL render one fixed layer over the whole viewport. `App` SHALL mount it once. The layer SHALL carry `role="status"` and `aria-live="polite"`, and its text SHALL be the store message. The loading spinner SHALL carry `aria-hidden` with the value `true`, so a screen reader reads the message once.

The layer SHALL block pointer input to the content below it. It SHALL NOT carry a close control, and Escape SHALL NOT hide it. It SHALL NOT trap focus. It SHALL NOT pause a gravity tick, an attract demo, or a demo board. It SHALL sit above an open `Game high scores` dialog, so a read of that dialog stays visible.

#### Scenario: The layer blocks the page

- **GIVEN** a running load over the game screen
- **WHEN** the player clicks a game control
- **THEN** the control receives no click
- **AND** the overlay stays visible

#### Scenario: The game keeps running

- **GIVEN** a playing game and a running load
- **WHEN** the gravity interval elapses
- **THEN** the client applies the tick
- **AND** the overlay stays visible until its stop function runs

#### Scenario: Escape does not hide the overlay

- **GIVEN** a visible overlay
- **WHEN** the player presses Escape
- **THEN** the overlay stays visible
- **AND** no game state changes

#### Scenario: The overlay covers an open dialog

- **GIVEN** an open `Game high scores` dialog whose read is in flight
- **WHEN** the overlay renders
- **THEN** the overlay sits above the dialog
- **AND** its message stays readable

### Requirement: Every read ends its load

`apps/pentix-web/src/games/pentix/useScoreRead.ts` SHALL call the stop function of a read in a `finally` block. A `200` answer, a failed answer, a late answer, and a component unmount SHALL each end that read's load once. The hook SHALL keep every in-flight stop function and SHALL call them all from its unmount cleanup.

#### Scenario: A failed read hides the overlay

- **GIVEN** a game high-score read in flight
- **WHEN** the request rejects
- **THEN** the load ends
- **AND** the overlay hides

#### Scenario: A late answer ends its own load

- **GIVEN** two game high-score reads in flight
- **WHEN** the older read answers last
- **THEN** both loads end
- **AND** the dialog shows the rows of the newer read

#### Scenario: An unmount ends its load

- **GIVEN** a game high-score read in flight
- **WHEN** the component that started it unmounts
- **THEN** the load ends
- **AND** the overlay hides

