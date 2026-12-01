## 1. Latest-row rule

- [x] 1.1 Add `latestHumanSessionId(rows)` to
  `apps/pentix-web/src/api/highScores.ts`. Keep the greatest `achievedAt` among the
  human rows, and take the smaller session id on a tie.
- [x] 1.2 Answer `undefined` when the answer holds no human row, and never return an AI
  session id.

## 2. Table marker

- [x] 2.1 In `apps/pentix-web/src/games/pentix/HighScoreTable.tsx`, add
  `scores__row--latest` and the title `Latest score` to the marked row.
- [x] 2.2 In `apps/pentix-web/src/App.css`, style the marked row with a warm background
  that matches the header accent.

## 3. Tests

- [x] 3.1 Cover the newest human row and one date with two ids. Cover an AI row
  with a later date and an answer without a human row.
- [x] 3.2 Cover that a later answer moves the marker.

## 4. Documentation and validation

- [x] 4.1 Describe the marker in the browser-client section of `README.md`.
- [x] 4.2 Run `npm run build:web`, the web suite, and `npm run lint`.
- [x] 4.3 Open the page, finish a game with the table visible, and confirm the new row
  carries the marker.
