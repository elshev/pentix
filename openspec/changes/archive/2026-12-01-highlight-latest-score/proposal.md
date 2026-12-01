## Why

The high-score table lists every stored row, and a finished game now enters it through
an import. The player cannot tell which row is the run that just ended. Every browser
game carries the name `Player01`, and the rows sit deep below the AI scores.

## What Changes

- Mark the row of the latest human score in the high-score table. The latest human row
  is the one with the greatest `achievedAt` among the human rows of the answer.
- Style that row with a distinct background and a `Latest score` title, so a glance
  finds it in the list.
- Add `latestHumanSessionId(rows)` to `apps/pentix-web/src/api/highScores.ts`, so the
  rule is one tested function and the table stays thin.

Not changed: the server, the wire form, the read, and every other row.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `high-score-panel`: the table marks the latest human score.

## Impact

Affected code:

- `apps/pentix-web/src/api/highScores.ts`: the latest human session id.
- `apps/pentix-web/src/games/pentix/HighScoreTable.tsx`: the row marker.
- `apps/pentix-web/src/App.css`: the highlight style.
- `tests/pentix-web.test.mjs`: the helper.
- `README.md`: the panel sentence.

Affected systems: the browser panel only. No server change, no store change, and no new
dependency. The change is additive inside the panel and needs no `/v1` work.

Affected teams: the browser owner.

## Rollback plan

Remove the marker and the style. No data changes, no migration, and no request changes,
so a revert needs one release of the client bundle.
