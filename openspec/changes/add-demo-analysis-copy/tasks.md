## 1. Demo copy module

- [x] 1.1 Add `apps/pentix-web/src/engine/demoCopy.ts` with `selectedDemoPiece(replay, cursor)` answering `start` and optional `nextStart` from `pieceStarts`.
- [x] 1.2 Add `demoPlanInput(replay, view, cursor)` returning `createDemoEngineInput(view.sessionAt(start))`.
- [x] 1.3 Add `demoFinalPosition(replay, view, cursor)`. Answer `undefined` without `nextStart`. Otherwise build `pieceId`, `pieceKey`, `angleStep`, `row`, `column`, and `cells` from `view.sessionAt(nextStart - 1)` and `getActiveCells`.
- [x] 1.4 Add `buildCopyStateText(replay, view, cursor)`. Render valid JSON with `board`, `piece`, and `position`. Keep each board row and orientation list on one line.
- [x] 1.5 Add `buildAiTaskText(replay, view, cursor)`. Answer `undefined` without the final position. Otherwise render the three blocks and task list of design D3 from one rule-path constant.

## 2. Pause overlay copy buttons

- [x] 2.1 Add a copy row below the replay control row in `PauseOverlay.tsx` under the same `demo-paused`, `isAdmin`, and replay record gate. Add `Copy state` and `Copy AI task` buttons with matching accessible names and titles.
- [x] 2.2 Enable `Copy state` for every selected piece. Disable `Copy AI task` when `buildAiTaskText` answers `undefined`, with the title `The piece has not locked yet.`.
- [x] 2.3 Call `navigator.clipboard.writeText` on each click. Leave the cursor, live session, and replay record unchanged, and handle a missing clipboard or rejected write without a game change.
- [x] 2.4 Add the copy row and button styles to `apps/pentix-web/src/App.css`.

## 3. Tests

- [x] 3.1 Cover `demoCopy.ts` in `tests/pentix-web.test.mjs`. Cover the selected piece at a start, inside a block, and at the next start. Cover the plan input at the piece start, the final position before the locking tick, and the absent final position for the active piece.
- [x] 3.2 Cover `buildCopyStateText`: the text parses to the exact `DemoEngineInput`, and a mid-piece cursor gives the same text as the piece start.
- [x] 3.3 Cover `buildAiTaskText`: the three blocks parse to the board, the piece and position, and the final position. Check the task list and the rule path.
- [x] 3.4 Add a source test for the overlay wiring. Check the two button labels and names, the shared gate, the disabled rule and title, and the clipboard call. Check that the cursor path stays unchanged.

## 4. Documentation and validation

- [x] 4.1 Add the demo copy texts term to `GLOSSARY.md`, and name the two copy buttons in the pause overlay term.
- [x] 4.2 Update the browser client text in `README.md` and `docs/foundation.md`.
- [x] 4.3 Run `npm run test` and `npm run lint`.
- [x] 4.4 Run the STE linter on the changed spec file and documents.
