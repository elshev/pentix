# Design: Pause hotkey, demo pause, and pause overlay

## Context

`apps/pentix-web/src/engine/phases.ts` defines the phases `demo`, `demo-over`,
`playing`, `paused`, and `game-over`. `isPlayerPhase` covers `playing` and
`paused`, `isDemoPhase` covers `demo` and `demo-over`, and `isActivePhase`
covers `playing` and `demo`.

In `gameReducer.ts`, `pause` and `resume` touch only `playing` and `paused`.
The `togglePause` reducer action is the one target of both the Pause button and
the `P` key. The `demo` phase therefore ignores a pause request today.

The main demo timer is `useDemoController(phase === 'demo' && !statsOpen, ...)`.
Each rail board runs `useDemoBoard`, which calls `useDemoStepper` with
`active: board.session.status === 'active'`. The reducer guards main demo steps
with `state.phase !== 'demo'`, but it applies a rail board step in every phase.

`Game.tsx` shows the paused overlay while `phase === 'paused'` and the
statistics popup is closed. `AuthUser` already holds `isAdmin`, and
`authStore.ts` restores it offline from the cached profile. `Game` receives no
`isAdmin` prop today.

## Goals / Non-Goals

**Goals:**

- Make `Control` the Pause and Resume hotkey for a player game and the demo.
- Let the attract demo pause and resume with its sessions intact.
- Stop the main demo, every rail board, and the rail swap while the demo is
  paused.
- Give the pause overlay a `Resume` button and the `Space` hotkey.
- Show the main board's frozen session to an `isAdmin` user in the overlay.
- Keep the overlay board as the one render source for a later step-by-step
  replay.

**Non-Goals:**

- Step-by-step replay back over the paused demo board. A later change adds it.
- A pause in `game-over`, `demo-over`, or the pending replay countdown.
- A pause of the rail boards during a player game pause. That behavior stays as
  it is.
- Any server, `pentix-core`, storage, or API change.

## Decisions

### D1. The demo pause is a `demo-paused` phase

`GamePhase` gains `demo-paused`. `isDemoPhase` answers `true` for it, so the
board name and the demo badge logic keep working. `isActivePhase` stays
`playing` or `demo`, so `move`, `rotate`, `tick`, and `drop` ignore the paused
demo without an extra guard.

Why: every existing view and reducer check reads the phase. A separate boolean
would add a second fact to check beside the phase and would let the two
disagree.

Alternatives: a `paused` flag on `GameState` would reuse the `paused` value, but
then every `phase === 'paused'` check would need the flag too. A separate phase
keeps one source of truth.

The reducer changes are small:

- `pause` maps `playing` to `paused` and `demo` to `demo-paused`.
- `resume` maps `paused` to `playing` and `demo-paused` to `demo`.
- `togglePause` calls the same two rules.
- `PHASE_LABELS['demo-paused']` is `Demo paused`.
- A shared `isPausePhase(phase)` helper answers `true` for `paused` and
  `demo-paused`, so the overlay, the controls, and the key map use one test.

### D2. `Control` toggles pause and ignores auto-repeat

`mapKeyToAction` answers `{ type: 'togglePause' }` for `key === 'Control'` in
`playing`, `paused`, `demo`, and `demo-paused`. The browser reports both
Control keys as `Control`. In `game-over` and `demo-over` the key maps to
nothing.

A held Control key sends repeated `keydown` events with `repeat` `true`. The
reducer would flip the phase on each event. `GameKeyContext` gains an optional
`repeat` field, and `readGameKey` drops the action of a repeat event whose
action is `togglePause`, while it still swallows the key. `useKeyboardControls`
passes `event.repeat`.

Why: the mapping table stays pure and the repeat rule lives beside the other
key rules. Other keys keep their repeat behavior, so holding Left still moves
the piece.

The `p` letter mapping stays as an alias. The `Settings` hint lists
`Ctrl/P pause`.

### D3. `Space` resumes a paused game

`mapKeyToAction` answers `{ type: 'resume' }` for `Space` in `paused` and
`demo-paused`. This check runs before the existing Space rules, so Space keeps
its hard drop in `playing` and its start and demo meanings in the other phases.

`Enter` in `demo-paused` answers `{ type: 'start' }`, the same as `Enter` in
`demo`. That keeps one rule for leaving the demo.

### D4. A demo pause holds the main board, every rail board, and the swap

The main demo stops because `useDemoController` is active only in `demo`.
`useDemoBoard` gains a `paused` argument, and `RightPanel` passes
`phase === 'demo-paused'`. The rail timers stop.

A timer that already fired can still deliver a step. The reducer therefore
answers `state` for a rail `demoTick` and a rail `demoAction` while the phase is
`demo-paused`. It already ignores main demo steps outside the `demo` phase.

`swapBoard` answers `state` in `demo-paused`, and `Game` passes `canSwap` as
`false` in that phase. A swap would replace both sessions under the frozen
view.

A player game pause keeps the current rail behavior, because the rail boards
run to completion during a player game and during its game-over screen.


### D6. The overlay board reads the main session and shows only for `isAdmin`

A new `PauseOverlay` component in `apps/pentix-web/src/games/pentix/` renders
the card. It replaces the inline `Overlay` use for the paused card. The card
holds the title, the `Resume` button, one hint line, and, for an admin, the
board.

- The title is `Paused` for `paused` and `Demo paused` for `demo-paused`.
- The `Resume` button dispatches `{ type: 'resume' }` and carries the title
  `Resume (Space)`.
- The hint line reads `Space resumes · Ctrl pauses`.
- The admin board renders `BoardView` of `state.session` in its compact form
  inside a labelled frame. The label is the main board name and the phase, for
  example `Pentix demo`. The board takes no clicks and records no action.

`App.tsx` passes `isAdmin={auth.state.user?.isAdmin === true}` to `Game`, and
`GameProps` gains an optional `isAdmin`. A guest and a signed-in non-admin get
`false`. The cached profile already carries `isAdmin`, so an offline restore
keeps the board for an admin.

Why the main session: the pause froze it on the main stage. It is also the
session that the demo timer advances. A later step-by-step replay can render
steps of this one session without a second source.

Alternatives: the overlay could show every rail board too. That adds height to
a card that covers the stage, and the next change can add a board selector in
its own layout.

### D7. Log records name the demo pause

`logEvents.ts` adds the `Demo paused` record with context `{ engineId }` for
the change to `demo-paused`. It answers `Demo resumed` for the change from
`demo-paused` to `demo`, and it keeps `Demo started` and `Demo restarted` for
the other changes.

### D8. Pause flow

```mermaid
sequenceDiagram
    participant U as Operator
    participant K as readGameKey
    participant R as gameReducer
    participant C as useDemoController
    participant B as useDemoBoard
    participant O as PauseOverlay
    U->>K: keydown Control (repeat false)
    K->>R: dispatch togglePause
    R->>R: phase demo -> demo-paused
    C->>C: active becomes false, timer clears
    B->>B: paused becomes true, timer clears
    R->>O: render main session and Resume
    U->>O: click Resume, or press Space
    K->>R: dispatch resume
    R->>R: phase demo-paused -> demo
    C->>C: active becomes true, new timer
    B->>B: paused becomes false, new timer
    O->>O: hide
```

## Risks / Trade-offs

- [A held Ctrl key flips pause repeatedly] -> the `repeat` guard in
  `readGameKey` drops the action of a repeat event.
- [A rail timer delivers a step after the pause] -> the reducer ignores rail
  steps in `demo-paused`, so the frozen board does not move.
- [Ctrl is also a browser and OS modifier] -> the mapping reads only the
  `Control` key event and calls `preventDefault` on it. A combination such as
  Ctrl+C sends its own key event for `c` and keeps working.
- [A paused demo looks stuck to a player who presses only a movement key] ->
  the overlay covers the stage. It shows the `Resume` button and the hint.
- [The admin board shows a player game during a player pause] -> both pause
  phases use one rule on one session. A later change can narrow the rule.
- [A pause during the replay countdown] -> `replayPending` already hides the
  pause card and the `Control` key maps to nothing while `enabled` is false.

## Migration Plan

1. No data migration. The change holds page memory only.
2. Deploy the web build with the server as it is.
3. Rollback reverts the commit and rebuilds the web app. No stored value names
   a phase, so the old build reads every stored record.
4. Run `npm run test` and `npm run lint`. Run the STE linter on the changed
   specs and documents.

### D5. The level selector retunes a paused demo

`changeLevel` treats `demo-paused` like `demo`, so the level selector and the
digit and `+`/`-` keys retune the main session and every rail session at once.
The sessions stay paused and render at the new level.
