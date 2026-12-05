## 1. High-score row presentation

- [x] 1.1 Add the shared `...` row-action label to
  `apps/pentix-web/src/games/pentix/highScoreRows.ts`, beside `PLAY_GLYPH` and
  `SCORE_ACTION_DISABLED_TITLE`.
- [x] 1.2 Add a pure row-action predicate to `highScoreRows.ts` that says whether
  a row may open its game scores given `isCurrent` and `actionsDisabled`.
- [x] 1.3 Change `ScoreRow.tsx` to render the `...` label while keeping the
  accessible name `Game scores for <name>` and the existing disabled title.
- [x] 1.4 Add a ref to the row's `...` button and a row `onDoubleClick` handler
  that calls the same `onOpenGameScores` with that button as the trigger.
- [x] 1.5 Make the double-click handler ignore the current row, disabled actions,
  and events whose target is inside a button.
- [x] 1.6 Change `ScoreTable.tsx` so the fifth and sixth header cells render no
  visible text and keep the accessible names `Game scores` and `Replay game`.
- [x] 1.7 Shrink the fifth column to fit `...` and keep the sixth column at the
  play-glyph width. Adjust the table CSS widths in `App.css`.
- [x] 1.8 Add a web test for the `...` label, the accessible names, the row-action
  predicate, and the header-label rule.

## 2. Default panel and first-paint read

- [x] 2.1 Export `DEFAULT_RIGHT_PANEL` with the value `high-scores` from
  `RightPanel.tsx`, and use it as the initial `rightPanel` value in `Game.tsx`.
- [x] 2.2 Add one mount read in `Game.tsx` when the initial panel is
  `high-scores`, using the current `showAiScores` value.
- [x] 2.3 Keep the selection and checkbox handlers at one read per change, so the
  mount read and a quick selection cannot duplicate a read.
- [x] 2.4 Add a web test for `DEFAULT_RIGHT_PANEL` and the first-paint panel
  value.

## 3. Refresh after every stored import

- [x] 3.1 Change `refreshScores` in `Game.tsx` to read the high-score list after a
  stored import even while `rightPanel` is `demo-boards`.
- [x] 3.2 Keep the open game dialog refresh in `refreshScores` and leave it
  untouched when the dialog is closed.
- [x] 3.3 Keep the refresh path in `refreshScores` so the list read cannot depend
  on the selected panel. The code review removed the trivial plan helper.

## 4. Cached `both` read for the game dialog

- [x] 4.1 Change `useGameHighScores.read` to take only `sessionId` and always
  build the endpoint with `type=both`.
- [x] 4.2 Remove the dialog read from the shared checkbox handler in `Game.tsx`.
  The panel keeps its own checkbox read, and the dialog filters locally.
- [x] 4.3 Add a pure `visibleGameScoreRows(rows, showAiScores)` helper in
  `highScoreRows.ts` that keeps human rows when the checkbox is off and every row
  when it is on.
- [x] 4.4 Use the helper in `GameHighScoreDialog.tsx` for the table, the rank, the
  latest-human marker, and the state line.
- [x] 4.5 Add a web test for the helper and the cached answer. Confirm in the
  manual pass that the dialog checkbox sends no high-score request.

## 5. Rail AI session saving

- [x] 5.1 Add a `boardSetOrigin` field, `player` or `demo`, to `GameState` in
  `gameReducer.ts`.
- [x] 5.2 Set `boardSetOrigin` to `player` for `start`, `restart`, and `replay`,
  and to `demo` for the attract demo and its restart. Keep it through game-over.
- [x] 5.3 Gate the demo-board log recording on `boardSetOrigin === 'player'`
  instead of the presence of `replay`.
- [x] 5.4 Remove the replay-only guard from `useDemoSessionImport.ts` and send one
  import per finished rail session of a player-origin board set.
- [x] 5.5 Include `gameId` in that body only while `state.replay` is defined.
  Always include `engineId`, `seedColumn`, `openingLevel`, and the piece actions.
- [x] 5.6 Remove the server rule that requires a stored game for an `engineId`
  body in `apps/pentix-server/src/session-imports.ts`.
- [x] 5.7 Build a new game from the body `pieceIds` when an `engineId` body has no
  `gameId`, and keep the stored-game replay path when it does.
- [x] 5.8 Keep the `seedColumn` requirement and check the seed against the game
  that the body actually uses.
- [x] 5.9 Update the server tests: change the old `engineId`-without-`gameId`
  `400` case to `201`, and assert the new game, AI session, and AI high-score row.
- [x] 5.10 Add reducer tests for `boardSetOrigin` and rail logging. Cover a
  fresh player game, a replay, and an attract demo.
- [x] 5.11 Add a client test that a fresh rail body omits `gameId` and a replay
  body includes it.

## 6. Replay game-over label

- [x] 6.1 Add a pure `restartActionLabel(isReplay)` helper for the values
  `Play again` and `New game`.
- [x] 6.2 Pass the replay origin into `GameOverOverlay.tsx` from
  `state.replay !== undefined` in `Game.tsx`.
- [x] 6.3 Use the helper for the visible label and the ` (Enter)` tooltip, and
  keep the `restart` action unchanged.
- [x] 6.4 Add a web test for both label values.

## 7. AI row gradient and styles

- [x] 7.1 Replace the AI row sky color in `App.css` with a neutral gray text
  gradient and a solid gray fallback.
- [x] 7.2 Keep the `...` button, the `Play` glyph, the latest-row tint, and the
  current-player color legible on an AI row.
- [x] 7.3 Check the two action columns keep their widths and one-line labels
  after the header text is removed.
- [x] 7.4 Add a CSS or style-rule test if the test setup can read the stylesheet.
  Otherwise record the manual check in the verification task.

## 8. Authentication form metadata

- [x] 8.1 Add `AUTH_FIELD_METADATA` to `authForm.ts` with the stable ids, names,
  and autocomplete values for the name, password, and repeat-password fields.
- [x] 8.2 Add the repeat-password ignore attributes to that value:
  `autoComplete="off"`, `data-1p-ignore`, `data-bwignore`,
  `data-lpignore="true"`, and `data-protonpass-ignore`.
- [x] 8.3 Change `AuthDialog.tsx` to use the metadata for each field, and
  associate each label through `htmlFor` and the matching `id`.
- [x] 8.4 Keep the name field as the initial focus and keep the current submit,
  mismatch, and busy rules.
- [x] 8.5 Add web tests for both modes and the repeat-field ignore set.

## 9. Documentation

- [x] 9.1 Update the high-score panel paragraph in `README.md`. Cover the
  default tab, the `...` action, double-click, hidden action headers, the one
  `both` dialog read, gray AI rows, and the refresh-while-hidden rule.
- [x] 9.2 Update the session-import paragraph in `README.md` and `GLOSSARY.md`
  with the rail body that omits `gameId`.
- [x] 9.3 Update the high-score and import sections of `docs/foundation.md`.
- [x] 9.4 Update the `High-score panel` glossary entry and add the password-manager
  field terms if the glossary uses them.

## 10. Verification

- [x] 10.1 Run `npm run build` and fix every TypeScript error.
- [x] 10.2 Run `npm run lint` and fix every finding.
- [x] 10.3 Run `npm test` and confirm the three test files pass.
- [x] 10.4 Load the app and confirm `High scores` is the default panel and loads
  without a selection click.
- [x] 10.5 Double-click a stored human row and an AI row. Confirm the game
  dialog opens once. Close it and confirm focus returns to the `...` button.
- [x] 10.6 Toggle the dialog `AI` checkbox and confirm the rows filter without a
  network request.
- [x] 10.7 Play a signed-in game with the rail selected and confirm the human row
  appears when the table is opened.
- [x] 10.8 Play a fresh game and confirm the finished rail sessions add AI rows.
- [x] 10.9 Finish a game that started from a high-score replay and confirm the
  restart button reads `New game`.
- [x] 10.10 Open the register form. Confirm a password manager fills the name and
  password, leaves the repeat field empty, and can save the login.
- [x] 10.11 Confirm the AI high-score row shows the gray gradient.
