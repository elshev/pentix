## Why

The high-score surfaces are close to finished but still make the player work. The
demo rail is the default panel. Rows hide their game-scores action behind a wide
`Scores` button. The game dialog refetches on every `AI` toggle. A score played
while the rail is visible can be missing when the table returns. Rail AI
sessions are only imported during a replay, so a normal player game does not fill
the AI table. The authentication form also carries no reliable password-manager
metadata, and the replay game-over card says `Play again` even though it starts a
new game.

## What Changes

- Make `High scores` the default right panel and read the list on first paint.
- Open the `Game high scores` dialog by double-clicking a stored row, as well as
  by the row action. Shrink the row action from `Scores` to `...`.
- Remove the visible `Game` and `Play` column headers while keeping both action
  columns and their accessible names.
- Refresh the high-score list after every stored session import, including while
  the rail is visible, so the next table view already holds the new row.
- Read the game dialog once per open with `type=both`, then filter the rows
  locally when the shared `AI` checkbox changes. The twenty-row cap stays.
- Record and import rail AI sessions for every player board set, not only a
  replay. A rail body without a stored game omits `gameId`. The server creates a
  game for that AI session and submits its AI high-score row.
- Render AI high-score rows with a neutral gray text gradient.
- Show `New game` at game over when the finished game started from a high-score
  replay, so the action cannot be mistaken for replaying the same game.
- Add stable `name`, `id`, and `autocomplete` metadata to the login and register
  fields, and mark the repeat-password field so password managers ignore it.
- Update the browser, server, tests, README, glossary, and capability docs.

## Capabilities

### New Capabilities

- `auth-form-autofill`: the password-manager metadata of the login and register
  form, including the rule that the repeat-password field is not filled or saved.

### Modified Capabilities

- `high-score-panel`: default tab, first-paint read, row double-click, `...` row
  action, hidden action headers, gray AI rows, locally filtered game dialog, and
  refresh while the rail is visible.
- `browser-gameplay`: the replay game-over card labels its restart action
  `New game` instead of `Play again`.
- `demo-boards`: rail sessions record a log and send one import for every player
  board set, while an attract demo still sends none.
- `session-import`: an AI rail body may omit `gameId`. The server then creates a
  game for that AI session.

## Impact

- `apps/pentix-web/src/games/pentix/Game.tsx`, `RightPanel.tsx`,
  `HighScoreTable.tsx`, `ScoreTable.tsx`, `ScoreRow.tsx`,
  `GameHighScoreDialog.tsx`, `HighScoreTable.tsx`, `useHighScores.ts`,
  `useGameHighScores.ts`, `useDemoSessionImport.ts`, `GameOverOverlay.tsx`, and
  `gameReducer.ts`.
- `apps/pentix-web/src/games/pentix/highScoreRows.ts` for the shared row label
  and class rules, and `apps/pentix-web/src/App.css` for the action widths and
  gray gradient.
- `apps/pentix-web/src/auth/AuthDialog.tsx` and
  `apps/pentix-web/src/auth/authForm.ts` for the autofill metadata.
- `apps/pentix-server/src/session-imports.ts` for an AI body without a stored
  game.
- `tests/pentix-web.test.mjs` and `tests/pentix-server.test.mjs`.
- `README.md`, `GLOSSARY.md`, `docs/foundation.md`, and the relevant capability
  docs.
- Affected teams: browser client owner, server API owner, QA for the two test
  files, and the documentation owner.
- Dependencies: none. The change uses the existing REST and React stack.

## Rollback Plan

1. Revert the change commit and rebuild the three packages.
2. The server change is additive: an AI body with `gameId` keeps its old replay
   path, and an old client never sends the new no-`gameId` AI body. A new server
   can therefore serve an old client.
3. New AI games and their high-score rows stay in the store. They follow the
   existing table limits, and the old build reads them without a schema change.
4. If the added AI rows must not remain, restore the pre-deploy data backup or
   remove the affected sessions through the existing storage path.
5. The browser change is a pure client build, so a rollback restores the old
   labels, default panel, and dialog read without touching stored data.
