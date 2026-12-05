## Why

The game high-score popup renders over the page, but the game keyboard stays
live. A press of Enter or Space starts a new player game behind the popup. Each
popup also repeats its own overlay, focus, and Escape code, so a new popup can
repeat the same defect.

## What Changes

- Add `apps/pentix-web/src/modal/` with the one `Modal` view and the modal open
  store. A popup renders through the view, so it is modal by default.
- The view moves focus into the card on open, keeps Tab inside the card, closes
  on Escape, and returns focus to the opener on close.
- Move `GameHighScoreDialog` and `AuthDialog` onto the shared view. Delete their
  own Escape listeners and their own focus return code.
- Block every mapped game key while a modal view is open. Enter and Space then
  reach the modal only, and no game starts.
- The Escape key closes only the topmost open modal, so a stacked popup keeps
  the one below it.
- Keep the running game, the attract demo, and each demo board running behind an
  open modal. The dialog pauses no timer.
- Delete every row of `high_scores`, `game_sessions`, and `games` from the local
  data file `C:\db\pentix\pentix.db` one time. No session references a `games`
  row after the delete, so the table holds no dead row.

## Capabilities

### New Capabilities

- `modal-view`: one shared modal view and its focus rules. The Escape rule for
  stacked modals and the rule that no game key acts while a modal is open.

### Modified Capabilities

- `browser-gameplay`: the key decision of the game listener ignores a key while
  a modal view is open.
- `high-score-panel`: the game high-score dialog renders through the shared
  modal view and keeps its existing read, table, and close behavior.

## Impact

Code:

- `apps/pentix-web/src/modal/` (new): `Modal.tsx` and `modalStore.ts`.
- `apps/pentix-web/src/engine/keyMap.ts`: one `modalOpen` entry in
  `GameKeyContext` and its rule.
- `apps/pentix-web/src/games/pentix/useKeyboardControls.ts`: the store read.
- `apps/pentix-web/src/games/pentix/GameHighScoreDialog.tsx` and
  `apps/pentix-web/src/auth/AuthDialog.tsx`: the shared view.
- `apps/pentix-web/src/App.css`: the `.modal` overlay rule replaces the
  `.game-scores` and `.dialog` overlay rules.
- `tests/pentix-web.test.mjs`: the modal store tests and the `readGameKey`
  cases.
- `docs/foundation.md` and `GLOSSARY.md`: the modal view term and the client
  structure entry.

Data:

- One delete against `C:\db\pentix\pentix.db`. Run `npm run backup:server`
  first, because the delete has no undo inside the database.

Affected teams:

- The client owner reviews the modal view and the keyboard rule.
- The data owner runs the one-time delete and confirms the row counts.

No API change, no dependency change, and no schema change.

## Rollback plan

1. Revert the commit that adds the modal view. The client keeps the earlier
   dialog code, and the earlier tests pass again.
2. The delete is not part of the revert. To restore the rows, stop the server,
   then copy the backup file that `npm run backup:server` wrote back to
   `C:\db\pentix\pentix.db`.
3. Delete `pentix.db-wal` and `pentix.db-shm` after the copy, so SQLite reads
   the restored file.
