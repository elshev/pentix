## 1. Server list value

- [x] 1.1 Add `both` to the `type` enum in
  `apps/pentix-server/src/api/schemas.ts`, and set the rejection message to
  `High score type must be one of: ai, both, human.`
- [x] 1.2 Reject a repeated `type` value with the same message and the same `400`
  status.
- [x] 1.3 Change the list entry schema to five positions and document the five in
  order, with the user type last.
- [x] 1.4 Add `both` to `HighScoreService.list`. Order the union of the two
  in-memory lists with `orderHighScoreEntries`, so one rule ranks every row.
- [x] 1.5 Add the row type at position `4` in `toCompactHighScore` of
  `apps/pentix-server/src/api/compact-views.ts`.
- [x] 1.6 Pass the new value through the `GET /v1/high-scores` handler in
  `apps/pentix-server/src/api/routes.ts`.

## 2. Client origin and endpoint

- [x] 2.1 Create `apps/pentix-web/src/api/endpoint.ts` with `HIGH_SCORE_PATH`,
  `configuredServerOrigin()`, and `highScoreEndpoint(origin, type)`. The
  endpoint sets `?type=human` or `?type=both`.
- [x] 2.2 Change `configuredClientLogOrigin()` in
  `apps/pentix-web/src/logging/endpoint.ts` to return
  `configuredServerOrigin()`. Keep `CLIENT_LOG_PATH` and `clientLogEndpoint`
  unchanged.

## 3. High-score read

- [x] 3.1 Create `apps/pentix-web/src/api/highScores.ts` with `HighScoreRow`,
  `HighScoreType`, `decodeHighScoreList(body, type)`,
  `fetchHighScores(fetchImpl, endpoint)`, `HIGH_SCORE_ROW_COUNT` (`10`), and
  `visibleHighScoreRows(rows)`.
- [x] 3.2 Reject a body whose `type` differs from the request, whose `scores` is
  not an array, or whose entry is not `5` positions of the stated forms. Read the
  row type from position `4` and the date through `decodeTimestamp` plus
  `utcDateFromMillis`.
- [x] 3.3 Accept an injected `fetch` so a test runs without a network, and read
  the body as JSON only for a `200` status.

## 4. Panel pieces

- [x] 4.1 Create `apps/pentix-web/src/games/pentix/useHighScores.ts`. Expose
  `read(showAiScores)`, which sends one read with `type=human` or `type=both`.
  Hold the `state` (`idle`, `loading`, `ready`, `failed`), the rows of the last
  good read, and one `useRef` read counter. Drop an answer whose counter is
  stale. Write one `warn` record `High scores load failed` with `endpoint` on
  failure.
- [x] 4.2 Create `apps/pentix-web/src/games/pentix/HighScoreTable.tsx`. Render
  the `AI` checkbox, the state line, the header row, and up to
  `HIGH_SCORE_ROW_COUNT` rows with rank, name, score, and
  `formatLocalDateTime(achievedAt)`. Render the `Type` column only while the box
  is on, with `Human` or `AI` in each cell.
- [x] 4.3 Create `apps/pentix-web/src/games/pentix/RightPanel.tsx`. Render the
  `Right panel` toggle with two `aria-pressed` buttons, the rail body, and the
  table body. Put `hidden` on the unselected body and keep both mounted.

## 5. Wire the panel into the game screen

- [x] 5.1 Replace the `aside.demo-rail` block in
  `apps/pentix-web/src/games/pentix/Game.tsx` with `RightPanel`, and pass the
  demo boards, the swap flag, and the dispatch.
- [x] 5.2 Add `rightPanel` state with `useState<RightPanelId>` and default
  `demo-boards`. On a real change, write one `debug` record `Right panel
  changed` with `panel`.
- [x] 5.3 Add `showAiScores` state with `useState<boolean>` and default `false`.
  On a change, write one `debug` record `AI scores shown` with `ai`.
- [x] 5.4 Start one read when the selection becomes `high-scores` and when
  `showAiScores` changes while the table shows. Leave the read untouched
  on a `demo-boards` selection.

## 6. Layout and styles

- [x] 6.1 Add `--rail-width` in `apps/pentix-web/src/App.css` for `4` slots plus
  `3` rail gaps, and set it to `2` slots plus `1` gap below `480` px.
- [x] 6.2 Give the right column that width, and style the toggle, the checkbox,
  and the table. Keep the columns of the table narrow enough for the rail width.

## 7. Development server

- [x] 7.1 Add one `server.proxy` entry for `/v1` to
  `http://127.0.0.1:3100` in `apps/pentix-web/vite.config.ts`, so a dev page can
  read the API at its own origin.

## 8. Server tests

- [x] 8.1 Update `tests/pentix-server.test.mjs` for the five-position entry and
  the new rejection message.
- [x] 8.2 Cover `type=both` with human rows of `1200` and `800` and an AI row of
  `1100`: the answer lists them in that order and marks each type.
- [x] 8.3 Cover a `both` tie on date, where the earlier row comes first and two
  rows of one date order by session id.
- [x] 8.4 Cover the extended document contract, so `GET /openapi.json` states the
  `both` value and the five positions.

## 9. Client tests

- [x] 9.1 Cover `highScoreEndpoint` for a named origin and for an empty origin,
  and for the `human` and `both` types, in `tests/pentix-web.test.mjs`.
- [x] 9.2 Cover `decodeHighScoreList` for a good human entry, a good AI entry, and
  a four-position entry. Cover an unknown type, an undecodable date, and a body
  whose `type` differs from the request.
- [x] 9.3 Cover `fetchHighScores` with a stub `fetch` for `200`, `400`, and a
  body that fails the entry rule.
- [x] 9.4 Cover `visibleHighScoreRows` with `12` rows: `10` stay and their order
  matches the answer.

## 10. Documentation and validation

- [x] 10.1 Describe the right panel, the toggle, the `AI` checkbox, and the table
  in `README.md`, in the browser-client section.
- [x] 10.2 Update the high-score section of `README.md`: the three `type` values,
  the five positions, and the new message.
- [x] 10.3 Add the `High-score panel` term to `GLOSSARY.md`.
- [x] 10.4 Run `npm run build`, `npm test`, and `npm run lint`.
- [x] 10.5 Open the page, switch both ways, and confirm that the rail keeps
  playing while hidden and that the column width does not move.
- [x] 10.6 With the box off and on, confirm that the table holds human rows only,
  then both tables. Confirm that an AI row carries the `AI: ` prefix.

## 11. Table column refinements

- [x] 11.1 Drop the `Type` column. Prefix the name cell of an AI row with
  `AI: `.
- [x] 11.2 Rename the `Achieved` header to `Date`, and show the day only through
  `LOCAL_DATE_FORMAT`.
- [x] 11.3 Widen the rank column to four digits and align its values right.
- [x] 11.4 Update the table requirement, the design, the proposal, and
  `README.md` with the four columns and the name prefix.
- [x] 11.5 Run `npm run build:web` and `npm run lint`.
- [x] 11.6 Scale the panel font 1.5 times on the checkbox, the state line, and
  the table. Widen the rank and score columns with it.

## 12. Mixed table and refresh fixes

- [x] 12.1 Render every row of the answer, in the answer's order. Add no row
  limit in the panel, because the server bounds the table.
- [x] 12.2 Read the list again after a successful session import while the
  table is visible.
- [x] 12.3 Bound the list by the measured board column height less the panel
  chrome, so the panel ends a little above the board bottom. Without a
  measurement the rule falls back to `40rem`.
- [x] 12.4 Cover a long answer: `12` entries keep all `12` rows.
- [x] 12.5 Update the table requirement, the design, and `README.md`, then run
  `npm run build:web`, the web suite, and `npm run lint`.


