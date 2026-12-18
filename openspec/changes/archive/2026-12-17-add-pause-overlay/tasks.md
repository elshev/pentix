## 1. Phase module

- [x] 1.1 Add `demo-paused` to `GamePhase` in `apps/pentix-web/src/engine/phases.ts`, and add `demo-paused: 'Demo paused'` to `PHASE_LABELS`.
- [x] 1.2 Answer `true` for `demo-paused` in `isDemoPhase`. Keep `isActivePhase` as `playing` or `demo`.
- [x] 1.3 Add `isPausePhase(phase)`, which answers `true` for `paused` and `demo-paused`.

## 2. Game reducer

- [x] 2.1 Change `pause`, `resume`, and `togglePause` in `apps/pentix-web/src/engine/gameReducer.ts` so `demo` maps to `demo-paused` and back.
- [x] 2.2 Make `changeLevel` retune the main session and the demo boards in `demo-paused` as it does in `demo`.
- [x] 2.3 Return `state` from a rail `demoTick` and a rail `demoAction` while the phase is `demo-paused`.
- [x] 2.4 Return `state` from `swapBoard` while the phase is `demo-paused`.

## 3. Key map and keyboard hook

- [x] 3.1 Map `Control` to `{ type: 'togglePause' }` in `mapKeyToAction` for `playing`, `paused`, `demo`, and `demo-paused`.
- [x] 3.2 Map `Space` to `{ type: 'resume' }` in `paused` and `demo-paused` before the existing `Space` rules. Keep the other `Space` actions.
- [x] 3.3 Map `Enter` to `{ type: 'start' }` in `demo-paused`.
- [x] 3.4 Add the optional `repeat` field to `GameKeyContext`. In `readGameKey`, swallow a repeat event whose action is `togglePause` and return no action.
- [x] 3.5 Pass `repeat: event.repeat` from `useKeyboardControls` in `apps/pentix-web/src/games/pentix/useKeyboardControls.ts`.

## 4. Log events

- [x] 4.1 Add the `Demo paused` record with context `{ engineId }` and the `Demo resumed` record for `demo-paused` to `apps/pentix-web/src/engine/logEvents.ts`.
- [x] 4.2 Keep `Demo started` for the other changes to `demo`, and keep `Demo restarted` for the change from `demo-over`.

## 5. Browser UI

- [x] 5.1 Add `PauseOverlay.tsx` in `apps/pentix-web/src/games/pentix/`. Render the title, the `Resume` button with the title `Resume (Space)`, the hint line `Space resumes · Ctrl pauses`, and the compact `BoardView` of the main session only when `isAdmin` is `true`.
- [x] 5.2 Label the admin board with the main board name and the phase, and take no pointer input on it.
- [x] 5.3 Add the optional `isAdmin` prop to `GameProps` in `Game.tsx`, and pass `isAdmin={auth.state.user?.isAdmin === true}` from `App.tsx`.
- [x] 5.4 Render `PauseOverlay` in `Game.tsx` when `isPausePhase(phase)` is `true`, `statsOpen` is `false`, and no replay start is pending. Remove the inline paused `Overlay` use.
- [x] 5.5 Pass `paused={phase === 'demo-paused'}` through `RightPanel` to `DemoBoard` and `useDemoBoard`, and stop the rail timer while it is `true`.
- [x] 5.6 Pass `canSwap` as `false` in `demo-paused` to `RightPanel`.
- [x] 5.7 Enable the Pause button in `Controls.tsx` for `playing`, `paused`, `demo`, and `demo-paused`, and show the label `Resume` for the two pause phases.
- [x] 5.8 Update the `Settings.tsx` hint to list `Ctrl/P pause` and the `Space` resume key.
- [x] 5.9 Add the pause overlay card, hint, and board frame styles to `apps/pentix-web/src/App.css`.

## 6. Tests

- [x] 6.1 Cover `mapKeyToAction` and `readGameKey` in `tests/pentix-web.test.mjs`: `Control` in the four phases, `Control` in `game-over` and `demo-over`, a repeat `Control` event, `Space` in `paused` and `demo-paused`, `Space` in `playing`, and `Enter` in `demo-paused`.
- [x] 6.2 Cover the reducer: `pause` and `resume` in `demo`, `togglePause` in `demo`, rail `demoTick` and `demoAction` in `demo-paused`, a main `demoTick` in `demo-paused`, `swapBoard` in `demo-paused`, and `setStartingLevel` in `demo-paused`.
- [x] 6.3 Cover `isDemoPhase`, `isActivePhase`, `isPausePhase`, and `PHASE_LABELS` for `demo-paused`.
- [x] 6.4 Cover `describeGameEvent` for `demo` to `demo-paused` and for `demo-paused` to `demo`.

## 7. Documentation and validation

- [x] 7.1 Add the `Pause overlay` term to `GLOSSARY.md`, and name the `demo-paused` phase in the attract demo entry.
- [x] 7.2 Run `npm run test` and `npm run lint`.
- [x] 7.3 Run the STE linter on the changed spec files and `GLOSSARY.md`.
