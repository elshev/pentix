# modal-view Specification

## Purpose
TBD - created by archiving change add-modal-view. Update Purpose after archive.
## Requirements
### Requirement: One modal view serves every popup

`apps/pentix-web/src/modal/Modal.tsx` SHALL render a popup over the page. The
view SHALL render one overlay with the class `modal` and one card with the card
class that its caller gives. The card SHALL carry `role` `dialog`, `aria-modal`
`true`, and `aria-labelledby` with the heading id that its caller gives.

A caller SHALL give the heading id, a close handler, and an optional initial
focus element. The view SHALL keep the page and the game mounted. The view SHALL
carry no close control of its own, so each popup states its own buttons.

The view SHALL take no open state of its own. A caller SHALL render it while the
popup is open and SHALL drop it on close.

#### Scenario: A popup renders over the mounted page

- **GIVEN** a caller that renders the view for the heading id `game-scores-title`
- **WHEN** the view mounts
- **THEN** the page holds one element with the class `modal`
- **AND** its card carries `role` `dialog`, `aria-modal` `true`, and
  `aria-labelledby` `game-scores-title`
- **AND** the game and the board stay mounted

#### Scenario: The card keeps the skin of its popup

- **GIVEN** a caller that passes the card class `game-scores__card`
- **WHEN** the view mounts
- **THEN** the card element carries the classes `modal__card` and
  `game-scores__card`

#### Scenario: A closed popup renders nothing

- **GIVEN** a caller that renders no view
- **WHEN** the page renders
- **THEN** the page holds no element with the class `modal`

### Requirement: The modal view owns focus and the Escape key

On open, the view SHALL move focus to the initial focus element of its caller.
Without an initial element, it SHALL move focus to the first focusable element
of the card. It SHALL focus the card itself when the card holds none.

The view SHALL keep Tab and Shift+Tab inside the card. A `Tab` on the last
focusable element SHALL move focus to the first one. A `Shift+Tab` on the first
one SHALL move focus to the last one. A `Tab` from outside the card SHALL move
focus to the card edge, so a lost focus never walks into the page.

The view SHALL close on Escape through the close handler of the topmost open
modal only. Escape SHALL leave each lower modal open.

On close, the view SHALL return focus to the element that had focus when it
opened.

#### Scenario: Focus enters the card

- **GIVEN** a closed popup whose opener is the `Scores` button of a stored row
- **WHEN** the popup opens with a `Close` button as its initial focus
- **THEN** the `Close` button holds focus

#### Scenario: Tab stays inside the card

- **GIVEN** an open popup whose last focusable element holds focus
- **WHEN** the player presses Tab
- **THEN** the first focusable element of the card holds focus
- **AND** no control outside the card holds focus

#### Scenario: A Tab from the page lands on the card

- **GIVEN** an open popup and a focus that a click on the backdrop moved to `body`
- **WHEN** the player presses Tab
- **THEN** the first focusable element of the card holds focus
- **AND** no control of the page holds focus

#### Scenario: Escape closes the topmost modal only

- **GIVEN** an open game dialog with an open authentication dialog over it
- **WHEN** the player presses Escape
- **THEN** the authentication dialog closes
- **AND** the game dialog stays open

#### Scenario: Close returns the focus

- **GIVEN** an open popup that the `Scores` button of a stored row opened
- **WHEN** the popup closes
- **THEN** the `Scores` button holds focus

### Requirement: The modal store holds the open count and the order

`apps/pentix-web/src/modal/modalStore.ts` SHALL hold the count of the open modals
and their open order. It SHALL serve `openModal`, `closeModal`,
`modalSnapshot`, `hasOpenModal`, and `isTopModal`.

`openModal` SHALL answer a handle with the new id and a close function. A close
call SHALL remove that id, and a repeated close call SHALL do nothing.

`modalSnapshot` SHALL answer the `modalCount` and the `topId` of the newest open
modal. `topId` SHALL be `undefined` while no modal is open. `hasOpenModal` SHALL
answer true while `modalCount` is above zero, and `isTopModal(id)` SHALL answer
true for the `topId` only. The game key listener and the Escape check SHALL read
those two predicates, so neither one compares the count or the id itself.

#### Scenario: An open increases the count

- **GIVEN** an empty store
- **WHEN** one modal opens
- **THEN** `modalCount` is `1`
- **AND** `topId` is the id of that modal

#### Scenario: A repeated close changes nothing

- **GIVEN** an open modal whose close function already ran
- **WHEN** the caller runs that close function again
- **THEN** `modalCount` stays `0`
- **AND** `hasOpenModal` answers false

#### Scenario: The predicates follow the open order

- **GIVEN** two open modals, the second after the first
- **WHEN** the store answers its predicates
- **THEN** `hasOpenModal` answers true
- **AND** `isTopModal` answers true for the second id only

#### Scenario: The newest modal is the top

- **GIVEN** two open modals, the second after the first
- **WHEN** the store reports its snapshot
- **THEN** `modalCount` is `2`
- **AND** `topId` is the id of the second modal

#### Scenario: A lower close keeps the top

- **GIVEN** two open modals
- **WHEN** the first of the two closes
- **THEN** `modalCount` is `1`
- **AND** `topId` stays the id of the second modal

### Requirement: No game key acts while a modal is open

The game key listener SHALL dispatch no action while the count of open modals is
above zero. `readGameKey` SHALL answer `swallow` `false` for every key while
`GameKeyContext` carries `modalOpen` `true`, so the modal keeps the key and the
page keeps its place.

The game, the attract demo, and each demo board SHALL keep running behind an open
modal. The modal SHALL pause no timer.

#### Scenario: Enter starts nothing behind the dialog

- **GIVEN** an open game dialog over a game-over board
- **WHEN** the player presses Enter
- **THEN** the client dispatches no action
- **AND** the board stays in the game-over phase

#### Scenario: Space starts no demo behind the dialog

- **GIVEN** an open game dialog over the attract demo
- **WHEN** the player presses Space
- **THEN** the client dispatches no action
- **AND** the demo keeps its session

#### Scenario: A digit picks no level behind the dialog

- **GIVEN** an open game dialog over a finished game
- **WHEN** the player presses `7`
- **THEN** the client dispatches no action
- **AND** the starting level keeps its value

#### Scenario: The key reaches the modal

- **GIVEN** an open dialog with a focused `Close` button
- **WHEN** the player presses Space
- **THEN** the game listener calls no `preventDefault`
- **AND** the `Close` button runs its action

#### Scenario: The game keeps running behind the dialog

- **GIVEN** an open dialog over a playing game and two demo boards
- **WHEN** a gravity interval elapses
- **THEN** the main board applies its tick
- **AND** each demo board applies its tick

