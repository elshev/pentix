## 1. Row placement module

- [x] 1.1 Create `apps/pentix-web/src/games/pentix/highScoreRows.ts` with
      `withCurrentPlayerRow(rows, currentRow)`. The function returns `rows`
      unchanged when `currentRow` is `undefined`. It returns `rows` unchanged
      when one row of `rows` carries the same `sessionId`. Otherwise it inserts
      `currentRow` before the first row with a lower score, or at the end.
- [x] 1.2 Mark the returned entry that came from `currentRow`, so the view can
      render the current row without a second lookup. Use one exported type,
      for example `RenderedScoreRow` with `row` and `isCurrent`.
- [x] 1.3 Add unit tests to `tests/pentix-web.test.mjs`. Cover the top rank,
      the middle rank, the tie below the equal rows, and the end of the list.
      Cover an empty answer, an existing session id, and no current row. Assert
      that the answer rows keep their order.

## 2. Table view

- [x] 2.1 Add the optional `currentRow: HighScoreRow | undefined` prop to
      `HighScoreTable`, and render `withCurrentPlayerRow(rows, currentRow)`.
- [x] 2.2 Give each `tr` the class of its origin: `scores__row--human`,
      `scores__row--ai`, or `scores__row--current`. The current row also
      carries `aria-current="true"` and the name suffix ` (you)`.
- [x] 2.3 Keep the rank of the rendered list as `index + 1`. The current row
      then takes a rank, and the rows below it move down by one.
- [x] 2.4 Pass `currentRow` from `RightPanel` to `HighScoreTable`, and add the
      prop to the `RightPanel` interface.
- [x] 2.5 Build the row in `Game.tsx` with `PLAYER_NAME`,
      `session.statistics.score`, `session.id`, `utcDateFromMillis` of
      `utcMillisNow()`, and the type `human`. Return `undefined` outside
      `playing`, `paused`, and `game-over`, and while `playerLog.pieces` is
      empty.

## 3. Style sheet

- [x] 3.1 Add `--table-font-size: 1.05rem` to `:root` in
      `apps/pentix-web/src/App.css`, and set `.scores__table` to that value.
- [x] 3.2 Set `.right-panel__button` `font-size` to `var(--table-font-size)`,
      and keep one line per label.
- [x] 3.3 Remove `opacity: 0.75` from `.scores__table thead th`, and set its
      `color` to `rgba(238, 242, 255, 0.75)` over the opaque
      `background: #0b1220`.
- [x] 3.4 Add `.scores__row--human`, `.scores__row--ai`, and
      `.scores__row--current` with three different text colors, and a `600`
      font weight for the current row. Keep each color legible on the panel
      background.

## 4. Startup banner

- [x] 4.1 Create `apps/pentix-server/src/startup-banner.ts` with
      `startupBannerLines({ url, apiReferencePath, apiDocumentPath })`. It
      returns the `=` line, the listening line, the API reference line, the
      OpenAPI document line, and the closing `=` line.
- [x] 4.2 Call the builder in `apps/pentix-server/src/main.ts` after the startup
      records, and write the lines through one `process.stdout.write` call.
      Keep every structured record unchanged.
- [x] 4.3 Add unit tests to `tests/pentix-server.test.mjs` for the banner lines:
      the `=` lines, both URLs, and the trailing newline.

## 5. Validation

- [x] 5.1 Run `npm run lint`.
- [x] 5.2 Run `npm test`.
- [x] 5.3 Run `npm run build`.
- [x] 5.4 Start the server with `npm run start:server` and confirm the banner
      names the `/docs` and `/openapi.json` URLs, and that `logs/*-server.log`
      holds no banner line.
- [x] 5.5 Open the page, select `High scores`, and confirm the current row moves
      when the score changes. Confirm the three colors and the ` (you)` suffix.
- [x] 5.6 Scroll a long table and confirm the header hides the rows below it.
- [x] 5.7 Confirm the toggle font against the table at a wide page and below
      `480` px.

## 6. Documentation

- [x] 6.1 Add the `Current-player row` term to `GLOSSARY.md`. State its class,
      its name suffix, its session id, and its placement rule.
- [x] 6.2 Correct the `High-score panel` entry of `GLOSSARY.md`. It still states
      a `10`-row limit, while the panel lists the whole answer.

## 7. Follow-up corrections

- [x] 7.1 End the current-player row at `game-over`. Add
      `showsCurrentPlayerRow(phase)` to
      `apps/pentix-web/src/games/pentix/highScoreRows.ts`, and use it in
      `Game.tsx`, because the import stores the session under a server id.
- [x] 7.2 Scroll the list to the current row. Add the `visible` prop to
      `HighScoreTable`, keep a ref on the current row, and call
      `scrollIntoView({ block: 'nearest' })` when the row appears or the panel
      becomes visible.
- [x] 7.3 Add the phase test to `tests/pentix-web.test.mjs`.
- [x] 7.4 Run `npm run lint`, `npm test`, and `npm run build`.
- [x] 7.5 Confirm in the browser that a finished game shows one row, and that a
      new game scrolls the table to the current row.
