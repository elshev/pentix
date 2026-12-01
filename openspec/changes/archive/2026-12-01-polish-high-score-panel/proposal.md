## Why

The high-score table does not show the player who is playing now. The player
cannot see the rank that the current score would earn. The table also uses one
color for every row, so a human row and an AI row look alike. Its sticky header
is translucent, so the rows show through it while the list scrolls. The toggle
buttons use a smaller font than the table entries.

The server console no longer isolates the API reference URL. Every startup fact
is one JSON record beside the request records, so a reader must search for the
`/docs` URL.

## What Changes

- Add one current-player row to the high-score table while the player session
  holds at least one played piece. The row takes the rank that its score earns,
  and it moves when the score changes. The row leaves the table when the server
  row of the same session id arrives.
- Color each row by its origin. A human row, an AI row, and the current-player
  row each carry a different text color. The current row also carries the name
  suffix `(you)` and `aria-current`, so color is not the only marker.
- Set the font size of the `Demo boards` and `High scores` buttons to the font
  size of a table entry. The button font family already follows the page.
- Make the high-score header opaque. The header keeps a lighter text color, and
  its background hides the rows that scroll under it.
- Write one plain-text startup banner to standard output. The banner names the
  listening URL, the API reference URL, and the OpenAPI document URL. The
  structured startup records stay unchanged.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `high-score-panel`: The table gains the current-player row and one text color
  per row origin. The panel toggle adopts the table font size. The sticky header
  becomes opaque. The row rules of the current-player row are new.
- `pentix-server-bootstrap`: The startup report gains one plain-text banner on
  standard output. The structured records and the log files stay unchanged.

## Impact

- `apps/pentix-web/src/games/pentix/highScoreRows.ts`: a new module that places
  the current-player row into the answer rows.
- `apps/pentix-web/src/games/pentix/HighScoreTable.tsx`: it renders the placed
  rows, the row colors, and the current-player marker.
- `apps/pentix-web/src/games/pentix/RightPanel.tsx`: it passes the current-player
  row to the table.
- `apps/pentix-web/src/games/pentix/Game.tsx`: it builds the current-player row
  from the player session.
- `apps/pentix-web/src/App.css`: the row colors, the button font size, and the
  opaque header.
- `apps/pentix-server/src/startup-banner.ts`: a new module that builds the banner
  lines, and `apps/pentix-server/src/main.ts` writes them.
- `tests/pentix-web.test.mjs` and `tests/pentix-server.test.mjs`: unit tests for
  the row placement and the banner lines.
- `GLOSSARY.md`: one term for the current-player row, and one corrected entry
  for the high-score panel.
- No API change, no stored value change, and no new dependency.

## Rollback Plan

Revert this change with one revert commit. The current-player row and the row
colors live in the web client, and the banner lives in the server process. A
revert removes them together, and the earlier table and console output return.
No stored value changes, so no data migration runs in either direction.

## Affected Teams

- The `apps/pentix-web` owner: the table, the panel, and the style sheet.
- The `apps/pentix-server` owner: the startup output of the server process.
