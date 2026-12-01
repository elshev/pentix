## Context

`apps/pentix-web/src/api/highScores.ts` decodes one answer into `HighScoreRow` values and keeps no derived state. `HighScoreTable` renders every row of the answer, and the panel re-reads after a session import. Every browser game carries the name `Player01`, and AI scores sit far above a human score. The run that just ended is therefore not obvious in the list.

## Goals / Non-Goals

**Goals:**

- One visible marker on the latest human row, moved by a later read.
- One tested function for the rule, with the table and the CSS kept thin.

**Non-Goals:**

- No per-player identity. The browser sends one name, so the newest row stands for the last run.
- No server field, no extra request, and no stored state.
- No change to the order or the rows.

## Decisions

### The marker is the newest human row

`latestHumanSessionId(rows)` scans the human rows and keeps the greatest `achievedAt`, with the smaller session id on a tie. The UTC date strings share one fixed width, so a string compare orders them.

Alternatives:

- A server flag per row. It needs a wire change and a stored value for a view detail.
- A local memory of the last imported session id. A page reload would forget it, and the table already holds the date.

### The table marks one row and nothing else

The row takes `scores__row--latest` and the title `Latest score`. The CSS adds a warm background and an accent bar. The marker then reads in both the human-only and the `both` tables without a new column.

Alternatives: a new `Latest` column. It costs width for a single marked row. A text marker in the name cell. It competes with the `AI: ` prefix.

## Risks / Trade-offs

- The page holds one name, so the marker tracks the newest row rather than a specific player. Mitigation: the table already shows one name for every browser run.
- A row imported with an older date would not win. Mitigation: the server stamps the import date, so a new import is the newest row.

## Migration plan

No migration. Ship the client bundle. A revert removes the marker and the style.
