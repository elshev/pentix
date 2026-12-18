## 1. Demo replay module

- [x] 1.1 Add `apps/pentix-web/src/engine/demoReplay.ts` with `DemoReplay`, `createDemoReplay(baseline)`, and `appendDemoReplayStep(replay, sessionBefore, sessionAfter, code)`.
- [x] 1.2 Make `appendDemoReplayStep` append one code, ignore `null`, and add `actions.length` to `pieceStarts` when `sessionAfter.nextPieceIndex` differs from `sessionBefore.nextPieceIndex`.
- [x] 1.3 Add `createDemoReplayView(replay, game)` with `totalSteps` and `sessionAt(step)`. Replay through `applySessionAction`, merge the returned game, cache one checkpoint at each piece start, and clamp the step.
- [x] 1.4 Add `replayControlTargets(step, replay)` that answers the target cursor for `backAction`, `backPiece`, `forwardAction`, and `forwardPiece`, or `undefined` when a control is disabled.

## 2. Game reducer record

- [x] 2.1 Add `readonly demoReplay?: DemoReplay` to `GameState` in `apps/pentix-web/src/engine/gameReducer.ts`. Add no field to `DemoBoardState`.
- [x] 2.2 Set `demoReplay` to `createDemoReplay(session)` in `createInitialState` and `startSession` for demo phases. Leave it undefined for a player session.
- [x] 2.3 Pass the applied code to `applyAdvance`: `SESSION_ACTIONS.tick` from the main `demoTick`, the plan code from the main `demoAction`, and no code from player paths. Append one step only in the `demo` phase and only for a non-null code.
- [x] 2.4 Set the `swapBoard` baseline to `createDemoReplay(board.session)`. Keep the record in `demo-paused`, `changeLevel`, and `applyGameSettings`. Leave rail steps unchanged.

## 3. Pause overlay controls

- [x] 3.1 Add `game` and optional `demoReplay` props to `PauseOverlay` in `apps/pentix-web/src/games/pentix/PauseOverlay.tsx`, and pass `state.game` and `state.demoReplay` from `Game.tsx`.
- [x] 3.2 Add a local cursor state that starts at `demoReplay.actions.length`. Render `createDemoReplayView(demoReplay, game).sessionAt(cursor)` on the admin board in `demo-paused`.
- [x] 3.3 Add four buttons below the board in the order `<`, `<<`, `>`, `>>` with the accessible names and titles `Back one action`, `Back one piece`, `Forward one action`, and `Forward one piece`. Disable each button from `replayControlTargets` and set the cursor on click.
- [x] 3.4 Keep the current overlay content for `paused`, guest pages, non-admin users, and a missing record. Keep the board frame free of pointer input.
- [x] 3.5 Add the replay control row styles to `apps/pentix-web/src/App.css`.

## 4. Tests

- [x] 4.1 Cover `demoReplay.ts` in `tests/pentix-web.test.mjs`. Cover appending `T`, a code, `null`, a blocked code, and a spawn start. Cover `sessionAt` at the end matching the live session and at an earlier action. Cover every control target and the disabled bounds from design D4. Cover the rebuilt board after a level change.
- [x] 4.2 Cover the reducer. Cover append on main `demoTick` and `demoAction`, no append on `null`, a piece start on a spawn, and no append on rail or player steps. Cover a new baseline on a new demo and on a swap, and a kept record on a pause and on a level change.
- [x] 4.3 Add a source test for the overlay wiring. Check the four button labels and accessible names, the `demo-paused` and `isAdmin` gate, the `sessionAt(cursor)` board, the disabled targets, and the `Game.tsx` props.

## 5. Documentation and validation

- [x] 5.1 Add the demo replay term to `GLOSSARY.md`, and name the replay controls in the pause overlay term.
- [x] 5.2 Update the browser client text in `README.md` and `docs/foundation.md`.
- [x] 5.3 Run `npm run test` and `npm run lint`.
- [x] 5.4 Run the STE linter on the changed spec file and documents.
