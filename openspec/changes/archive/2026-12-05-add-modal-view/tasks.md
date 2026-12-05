## 1. Modal store

- [x] 1.1 Add `apps/pentix-web/src/modal/modalStore.ts` with `ModalSnapshot`, `openModal`, `closeModal`, `modalSnapshot`, `hasOpenModal`, and `isTopModal`. Copy the shape of `loadingStore.ts`: one module value and one frozen snapshot. A repeated close does nothing.
- [x] 1.2 Give `openModal` a handle that holds the new id and a close function. Keep the open ids in order, so `topId` names the newest one.
- [x] 1.3 Add the store tests to `tests/pentix-web.test.mjs`. Cover five cases: one open raises `modalCount` to `1`, and a second open moves `topId`. The two predicates follow the order. A repeated close changes nothing. A close of a lower modal keeps the top id.

## 2. Modal view

- [x] 2.1 Add `apps/pentix-web/src/modal/Modal.tsx` with the props `titleId`, `cardClass`, `children`, `onClose`, `initialFocus`, an optional `returnFocusTo`, and an optional `restoreFocus` function.
- [x] 2.2 Render one `.modal` overlay and one `.modal__card` card with the caller card class, `role` `dialog`, `aria-modal` `true`, and `aria-labelledby` set to `titleId`.
- [x] 2.3 On mount, record the focused element, call `openModal()`, and focus `initialFocus`, else the first focusable element of the card, else the card with `tabIndex` `-1`.
- [x] 2.4 Answer Escape through `onClose` only while `isTopModal` names this id. Answer Tab with the first and last focusable element of the card. A Tab that starts outside the card lands on the card edge.
- [x] 2.5 On unmount, close the handle and return focus to the recorded element when `restoreFocus` answers true and that element is still connected.
- [x] 2.6 Add the `.modal` and `.modal__card` rules to `apps/pentix-web/src/App.css`. Move the overlay geometry of `.game-scores` into `.modal` and delete the `.game-scores` and `.dialog` overlay rules, so the two cards keep their own skin.

## 3. Game key block

- [x] 3.1 Add `modalOpen` to `GameKeyContext` in `apps/pentix-web/src/engine/keyMap.ts`, and answer `{ swallow: false }` for a true value before the `textEntry` rule.
- [x] 3.2 Read `modalSnapshot().modalCount > 0` in `useKeyboardControls.ts` and pass it as `modalOpen`. Change no effect dependency, because one read per keydown needs none.
- [x] 3.3 Update the `readGameKey` cases in `tests/pentix-web.test.mjs` for the new field. Add one case per phase that shows `modalOpen` `true` answers `{ swallow: false }` for `Enter`, `Space`, `7`, `r`, and `ArrowLeft`.

## 4. Popups on the shared view

- [x] 4.1 Render `GameHighScoreDialog` through `Modal` with `cardClass` `game-scores__card`, `titleId` `game-scores-title`, and the `Close` button ref as `initialFocus`. Delete its own focus effect and its own `document` keydown listener.
- [x] 4.2 Pass `restoreFocus={() => !skipFocusReturn.current}` from `GameHighScoreDialog`, so a `Play` press still starts the replay without a focus return.
- [x] 4.3 Render `AuthDialog` through `Modal` with `cardClass` `dialog__card`, `titleId` `auth-dialog-title`, and the name input ref as `initialFocus`. Delete its own `onKeyDown` Escape handler and its own focus effect.
- [x] 4.4 Confirm that the two popups keep every control, label, and error line, and that neither one carries `role`, `aria-modal`, or `aria-labelledby` of its own.

## 5. Documentation

- [x] 5.1 Add a `Modal view` entry to `GLOSSARY.md` in the process artifacts section. State the overlay, the single open order, the focus rules, and the key rule.
- [x] 5.2 Update the `apps/pentix-web` entry of `docs/foundation.md` so it names `apps/pentix-web/src/modal/` as the one popup layer.
- [x] 5.3 Add one `apps/pentix-web/src/modal/` line to the client file list of `README.md` when that list names the auth and loading folders. `README.md` holds no such list, so the change adds no line.

## 6. Verification

- [x] 6.1 Run `npm run lint` and confirm that no rule reports a problem.
- [x] 6.2 Run `npm test` and confirm that the core, server, and client suites pass.
- [x] 6.3 Run `npm run build:web` and confirm that the compiler reports no error.
- [x] 6.4 Open the high-score panel over a game-over board, open the dialog of a stored row, and press Enter and Space. Confirm that the board stays in the game-over phase.
- [x] 6.5 Open the authentication dialog from the game-over card over an open game dialog. Press Escape once and confirm that only the authentication dialog closes.
- [x] 6.6 Press `Play` in the game dialog and confirm that the replay starts and that focus does not return to the stored row.

A person ran these three steps by hand in a browser, because this workspace holds no
browser automation and no DOM test layer.

## 7. One-time data cleanup

- [x] 7.1 Stop `PentixServer` so the data file holds no open file handle and no WAL. No server process held the data file, so nothing stopped.
- [x] 7.2 Run `npm run backup:server` and record the written backup file name.
- [x] 7.3 Count the rows of `high_scores`, `game_sessions`, and `games` in `C:\db\pentix\pentix.db` and record the three values.
- [x] 7.4 Run one transaction with `DELETE FROM high_scores;`, `DELETE FROM game_sessions;`, and `DELETE FROM games;` through `node:sqlite`. Use this command from the repository root:

      ```powershell
      node --input-type=module -e "import { DatabaseSync } from 'node:sqlite'; const db = new DatabaseSync('C:\\db\\pentix\\pentix.db'); db.exec('BEGIN; DELETE FROM high_scores; DELETE FROM game_sessions; DELETE FROM games; COMMIT;'); console.log(db.prepare('SELECT (SELECT COUNT(*) FROM high_scores) AS highScores, (SELECT COUNT(*) FROM game_sessions) AS sessions, (SELECT COUNT(*) FROM games) AS games').get()); db.close();"
      ```

- [x] 7.5 Read the three counts again and confirm that each one is `0`.
- [x] 7.6 Start `PentixServer`, open the high-score panel, and confirm that the panel shows `No scores yet.` and that the server starts without a schema error.

The run recorded these values:

- Backup file: `C:\db\Backups\pentix\202612050958-pentix.db`.
- Rows before the delete: `high_scores` `131`, `game_sessions` `131`, `games` `36`.
- Rows after the delete: `high_scores` `0`, `game_sessions` `0`, `games` `0`. The `users` table keeps `13` rows, and `PRAGMA user_version` stays `3`.
- Server start: `GET /v1/high-scores?type=human` answers `200` with `{"type":"human","scores":[]}`, and the startup log holds no error.
