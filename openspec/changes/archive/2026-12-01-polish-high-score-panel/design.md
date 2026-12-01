## Context

`HighScoreTable` renders the rows of one `GET /v1/high-scores` answer and nothing
else. The running player has no row until the session import stores it, so the
table never shows the rank that the current score would earn. The row elements
carry no origin class, so every row shows the same text color. The sticky header
rule sets `opacity: 0.75` on each `th`, and the opacity covers the background
too, so the rows show through the header while the list scrolls.

The panel toggle uses `font-size: 0.72rem`, while a table entry uses
`font-size: 1.05rem`. The two values live in two rules, so they drift apart.

The server writes every startup fact as one JSON record through the Pino logger.
The API reference URL is one field of one record among the request records, so a
reader must search standard output for it.

## Goals / Non-Goals

**Goals:**

- Show the running player in the table, at the rank that the current score
  earns, and move that row when the score changes.
- Give a human row, an AI row, and the current-player row three different text
  colors, without relying on color alone.
- Make the panel toggle use the table font size from one shared value.
- Make the sticky header opaque, so scrolled rows never show through it.
- Name the API reference URL in one isolated banner on standard output.

**Non-Goals:**

- No change to `GET /v1/high-scores`, its entry form, or its order.
- No provisional write to the server while a player game runs.
- No new dependency, no `pino-pretty`, and no change to the JSON log line form.
- No change to the `AI` checkbox behavior or the panel width.

## Decisions

### One pure client function places the current-player row

`withCurrentPlayerRow(rows, currentRow)` in
`apps/pentix-web/src/games/pentix/highScoreRows.ts` copies the answer rows and
inserts the current row before the first answer row with a lower score. A tie
leaves the current row below the equal answer rows. The answer already breaks a
tie by the achievement date, then by the session id. The function drops the
current row when the answer already holds its session id.

Alternatives:

- Ask the server for a merged list. Rejected, because the server stores a row
  only after the session import, so the running score is not stored state.
- Sort the combined list inside the component. Rejected, because the table
  requirement forbids a re-sort of the answer rows, and one insert keeps that
  order exact.
- Render the current row outside the table. Rejected, because then it carries no
  rank and it cannot show where the score would place.

The module is a plain `.ts` file, so `tests/pentix-web.test.mjs` can load it
through `--experimental-strip-types`. A `.tsx` module cannot load there.

### `Game` builds the row and the table stays a pure view

`Game.tsx` holds the player phase, the session, and the player log, and it
builds the row from them. `RightPanel` passes the row down, and `HighScoreTable`
renders it. The row carries the player session id, `PLAYER_NAME`, the score of
`session.statistics.score`, `utcDateFromMillis(utcMillisNow())`, and the type
`human`. The date therefore stays a UTC date string, and the view formats it.

The row exists while the phase is `playing` or `paused` and the player log holds
at least one piece. A fresh session therefore shows no row, and the attract demo
shows no row. `showsCurrentPlayerRow(phase)` in
`apps/pentix-web/src/games/pentix/highScoreRows.ts` states that rule, so the node
test suite covers the phase list.

The `game-over` phase holds no row. The session import sends the name, the
opening level, the piece ids, and the actions. The server stores the session
under a new server id. The current row and the stored row therefore never share a
session id, and the dedupe rule cannot join them. A current row at `game-over`
would show the same name and score twice. The row leaves at the transition, and
the stored row arrives after the import answer.

### The list scrolls to the current row when that row appears

`HighScoreTable` holds a ref to the current row and one effect over the row
session id and the `visible` prop. The effect calls
`scrollIntoView({ block: 'nearest' })` when a new current row appears and when
the panel becomes visible. A game that starts while the operator reads the panel
therefore scrolls to the new row at the last rank. A panel that opens mid-game
shows the row as well. The effect ignores a score change, which keeps the
position that the operator chose.

Alternatives:

- Scroll the region to the bottom on every render of a current row. Rejected,
  because the row would drag the view back on every tick.
- Scroll to the last row only. Rejected, because a mid-game panel would show the
  bottom of the list instead of the running row.

### One shared font-size value serves the table and the toggle

`:root` gains `--table-font-size: 1.05rem`. `.scores__table` and
`.right-panel__button` both read it, so the two rules cannot drift. The button
keeps `flex: 1 1 auto`, `min-width: 0`, and one line of text. At the `480` px
rail width of two slots the two labels still fit beside each other.

Alternatives: copy `1.05rem` into the button rule. Rejected, because a later
table resize would leave the toggle behind.

### The header keeps an opaque background and moves its lightness into the color

The header rule drops `opacity: 0.75` and sets
`color: rgba(238, 242, 255, 0.75)` over the existing opaque `background`. The
text stays lighter than the row text, and the background hides every scrolled
row. The opacity applied to the whole cell, including the background, which made
the header translucent.

Alternatives: add a second opaque element on top of the header. Rejected,
because one background property covers the case with no extra node.

### Colors come from three row classes, and two text markers back them up

The row element carries `scores__row--human`, `scores__row--ai`, or
`scores__row--current`. The three classes set three colors on the existing dark
palette, and the current row adds its color weight of `600`. The `AI: ` prefix
and the ` (you)` name suffix already state the origin in text. The current row
also carries `aria-current`, so the color is not the only marker.

Alternatives: set the color inline per row. Rejected, because the style sheet is
the one place that holds color, and a class stays greppable.

### The banner is plain text beside the JSON records

`startupBannerLines({ url, apiReferencePath, apiDocumentPath })` in
`apps/pentix-server/src/startup-banner.ts` builds the lines. `main.ts` writes
them through one `process.stdout.write` call, after the logger records land. The
banner names the listening URL, the API reference URL, and the OpenAPI document
URL. It holds one line of `=` characters above and below the URLs. The banner
never reaches `server.log`, so the log file keeps one JSON object per line.

The standard-output destination writes synchronously. A buffered destination
would print the banner before the records that the process writes first.

Alternatives:

- Add `pino-pretty` and print the records as text. Rejected, because it adds a
  dependency and it changes the log line form, which the logging requirement
  fixes.
- Write the banner through the logger. Rejected, because that is the burial the
  banner must undo.
- Raise the level of the API reference record to `warn`. Rejected, because the
  level states severity, not visibility.

### Flow of the current-player row

```mermaid
sequenceDiagram
  participant R as gameReducer
  participant G as Game
  participant P as RightPanel
  participant H as HighScoreTable
  participant W as withCurrentPlayerRow
  R->>G: phase, session, playerLog
  G->>G: build the row from the score and the session id
  G->>P: rows of the answer and the current row
  P->>H: rows and currentRow
  H->>W: rows, currentRow
  W-->>H: rows with the current row placed
  H-->>P: ranks, origin classes, current marker
```

### Flow of the startup banner

```mermaid
sequenceDiagram
  participant M as main
  participant S as startPentixServer
  participant L as server logger
  participant O as standard output
  participant F as server.log
  M->>S: start with storage and loggers
  S-->>M: url
  M->>L: startup info records
  L->>O: one JSON line per record
  L->>F: one JSON line per record
  M->>M: startupBannerLines({url, apiReferencePath, apiDocumentPath})
  M->>O: banner lines, plain text
```

## Risks / Trade-offs

- The row uses the client clock → a game that crosses midnight can show the
  later day. The stored row replaces it after the import, and that row keeps the
  stored day.
- The row leaves at `game-over`, before the import answers → the table holds no
  row of that session for a moment. The stored row appears when the import
  answers, and a failed import leaves no row of that session.
- A larger button font can crowd the two labels at the narrow rail width → the
  buttons keep `min-width: 0`, `flex: 1 1 auto`, and one line. The task list
  confirms both rail widths.
- A reader or a log shipper can read the banner as a record → the banner reaches
  standard output only, and the records stay before it. Each record is still one
  JSON line.
- A reader who cannot see color can miss the origin → the `AI: ` prefix, the
  ` (you)` suffix, and `aria-current` state the origin in text.

## Migration Plan

The change stores no value and changes no API body, so no migration runs. The
client and the server can deploy in either order. Revert the change with one
revert commit, which restores the earlier table and the earlier console output.

## Open Questions

None. The five items are independent, and each commits on its own.
