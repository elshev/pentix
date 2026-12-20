# Decision records

This page indexes the decision records of the repository. A decision record states the context of one choice, the alternatives, and the reason for the choice.

A spec states what must stay true. A decision record states why one option won. The two files have different jobs, and a spec is not a decision record. The [glossary](../../GLOSSARY.md) repeats that distinction under **Process artifacts**.

## How to use this index

1. Find the record by date, by change, or by scope.
2. Open the `design.md` link for the context and the reason.
3. Read the status. A superseded record is history. The record that replaced it holds the current rule.

A status needs evidence in the records. A later record names the earlier decision that it replaces. When no record names the older decision, the status stays `Accepted`.

Allowed status values:

- `Accepted` — no later record replaces this decision.
- `Partly superseded by <record>` — a later record replaces some decisions of this record. The rest still stand.
- `Superseded by <record>` — a later record replaces the decision of this record.

## Records

| Date | Record | Scope | Status |
| --- | --- | --- | --- |
| 2026-04-06 | [bootstrap-pentix-server-foundation](../../openspec/changes/archive/2026-04-06-bootstrap-pentix-server-foundation/design.md) | Workspace layout, shared piece primitives, Delphi catalog port, `5Corner` parity, server scaffold | Accepted |
| 2026-10-26 | [add-start-game-session](../../openspec/changes/archive/2026-10-26-add-start-game-session/design.md) | Session-start contract, serializable session snapshot, opening statistics | Partly superseded by [separate-games-and-sessions](../../openspec/changes/archive/2026-10-29-separate-games-and-sessions/design.md) |
| 2026-10-29 | [separate-games-and-sessions](../../openspec/changes/archive/2026-10-29-separate-games-and-sessions/design.md) | Game owns the piece sequence, session owns the cursor, `sessionId` renamed to `id`, `POST` for state changes | Partly superseded by [add-user-management](../../openspec/changes/archive/2026-10-30-add-user-management/design.md) |
| 2026-10-30 | [add-user-management](../../openspec/changes/archive/2026-10-30-add-user-management/design.md) | `User` in `pentix-core`, UUIDv7 identity, duplicate name returns `409`, required `userId` on session start | Accepted |
| 2026-11-04 | [add-gameplay-mechanics](../../openspec/changes/archive/2026-11-04-add-gameplay-mechanics/design.md) | Pure gameplay functions, `game-over` status, `blocks` counter, Delphi scoring and leveling | Partly superseded by [http-and-engine-refactoring](../../openspec/changes/archive/2026-11-06-http-and-engine-refactoring/design.md) |
| 2026-11-06 | [http-and-engine-refactoring](../../openspec/changes/archive/2026-11-06-http-and-engine-refactoring/design.md) | `GameSessionEngine` class in `session-engine.ts`, HTTP primitives split from the handler | Partly superseded by [use-hono-as-http](../../openspec/changes/archive/2026-11-06-use-hono-as-http/design.md) |
| 2026-11-06 | [use-hono-as-http](../../openspec/changes/archive/2026-11-06-use-hono-as-http/design.md) | Hono adapter server, declarative routes, unchanged status codes and content type | Partly superseded by [add-api-reference-ui](../../openspec/changes/archive/2026-11-25-add-api-reference-ui/design.md) |
| 2026-11-13 | [add-browser-gameplay-ui](../../openspec/changes/archive/2026-11-13-add-browser-gameplay-ui/design.md) | Client-local engine instead of the REST API, React reducer state, board and controls | Partly superseded by [move-statistics-to-engine](../../openspec/changes/archive/2026-11-15-move-statistics-to-engine/design.md) and [reorganize-ui](../../openspec/changes/archive/2026-11-16-reorganize-ui/design.md) |
| 2026-11-14 | [add-demo-mode](../../openspec/changes/archive/2026-11-14-add-demo-mode/design.md) | `demo` phase instead of `ready`, Delphi demo parity, auto-play rules | Partly superseded by [improve-demo-level-management](../../openspec/changes/archive/2026-11-15-improve-demo-level-management/design.md) and [fix-demo-cycle-timing](../../openspec/changes/archive/2026-11-17-fix-demo-cycle-timing/design.md) |
| 2026-11-14 | [add-game-piece-set](../../openspec/changes/archive/2026-11-14-add-game-piece-set/design.md) | Available-piece set on `PentixGame`, private builder, Tetris preset | Accepted |
| 2026-11-14 | [add-session-replay-log](../../openspec/changes/archive/2026-11-14-add-session-replay-log/design.md) | Action alphabet without soft drop, per-piece action log, deterministic replay | Accepted |
| 2026-11-14 | [introduce-storage-repositories](../../openspec/changes/archive/2026-11-14-introduce-storage-repositories/design.md) | Repository interface for each entity, in-memory and SQLite implementations | Accepted |
| 2026-11-15 | [add-demo-engines-registry](../../openspec/changes/archive/2026-11-15-add-demo-engines-registry/design.md) | Demo-engine contract in `pentix-core`, validating registry, one module per engine | Partly superseded by [add-ai-demo-engines](../../openspec/changes/archive/2026-11-17-add-ai-demo-engines/design.md) |
| 2026-11-15 | [demo-last-tick-move](../../openspec/changes/archive/2026-11-15-demo-last-tick-move/design.md) | Destination planner compares one-column side-steps, last-tick move scores the further landing | Partly superseded by [improve-demo-engines](../../openspec/changes/archive/2026-11-17-improve-demo-engines/design.md) and [fix-demo-cycle-timing](../../openspec/changes/archive/2026-11-17-fix-demo-cycle-timing/design.md) |
| 2026-11-15 | [improve-demo-contact-tiebreak](../../openspec/changes/archive/2026-11-15-improve-demo-contact-tiebreak/design.md) | Contact scoring and tie-break for the classic destination planner | Accepted |
| 2026-11-15 | [improve-demo-level-management](../../openspec/changes/archive/2026-11-15-improve-demo-level-management/design.md) | Level controls clamp to `0`–`9`, default level `9`, Delphi tick interval, demo retune | Accepted |
| 2026-11-15 | [move-statistics-to-engine](../../openspec/changes/archive/2026-11-15-move-statistics-to-engine/design.md) | Action and per-piece counters in `GameSessionStatistics` instead of the browser reducer | Accepted |
| 2026-11-15 | [statistic-display](../../openspec/changes/archive/2026-11-15-statistic-display/design.md) | Client-side statistic collection and locked-piece attribution | Superseded by [move-statistics-to-engine](../../openspec/changes/archive/2026-11-15-move-statistics-to-engine/design.md) |
| 2026-11-15 | [delay-after-game-over](../../openspec/changes/archive/2026-11-15-delay-after-game-over/design.md) | Game-over cooldown in reducer state (`gameOverReady`). | Superseded by [fix-demo-cycle-timing](../../openspec/changes/archive/2026-11-17-fix-demo-cycle-timing/design.md) |
| 2026-11-16 | [add-demo-boards](../../openspec/changes/archive/2026-11-16-add-demo-boards/design.md) | Demo board set in the reducer, one factory, shared piece sequence, registry-driven rail | Partly superseded by [switch-main-demo](../../openspec/changes/archive/2026-11-16-switch-main-demo/design.md) and [add-ai-demo-engines](../../openspec/changes/archive/2026-11-17-add-ai-demo-engines/design.md) |
| 2026-11-16 | [cleanup-spec-drift](../../openspec/changes/archive/2026-11-16-cleanup-spec-drift/design.md) | Spec text corrections, level ownership, one merged level requirement | Accepted |
| 2026-11-16 | [reorganize-ui](../../openspec/changes/archive/2026-11-16-reorganize-ui/design.md) | 20% larger minos, one centered column, statistics above the board | Accepted |
| 2026-11-16 | [switch-main-demo](../../openspec/changes/archive/2026-11-16-switch-main-demo/design.md) | Main board engine id in `GameState`, default engine `random` | Superseded by [add-ai-demo-engines](../../openspec/changes/archive/2026-11-17-add-ai-demo-engines/design.md) |
| 2026-11-17 | [add-ai-demo-engines](../../openspec/changes/archive/2026-11-17-add-ai-demo-engines/design.md) | One file with four exports, authored-plan adapter, seven engines, `delphi5` as default | Partly superseded by [add-7-ai-engines](../../openspec/changes/archive/2026-11-21-add-7-ai-engines/design.md) |
| 2026-11-17 | [improve-demo-engines](../../openspec/changes/archive/2026-11-17-improve-demo-engines/design.md) | Last-tick log shape, combined demo step, classic heuristic on the `0`/`1` board, memoized offsets | Partly superseded by [fix-demo-cycle-timing](../../openspec/changes/archive/2026-11-17-fix-demo-cycle-timing/design.md) |
| 2026-11-17 | [fix-demo-cycle-timing](../../openspec/changes/archive/2026-11-17-fix-demo-cycle-timing/design.md) | Gravity step and steering step split, one clock per board, board-set cycle restart, Space semantics | Accepted |
| 2026-11-21 | [add-7-ai-engines](../../openspec/changes/archive/2026-11-21-add-7-ai-engines/design.md) | `<vendor>-<version>[-<variant>]-<mode>-demo-engine.ts` grammar, seven engines, demo-board card | Accepted |
| 2026-11-25 | [add-api-reference-ui](../../openspec/changes/archive/2026-11-25-add-api-reference-ui/design.md) | Schema-first routes through `@hono/zod-openapi`, `/openapi.json`, `/docs`, `415` rule | Accepted |
| 2026-11-25 | [add-server-play-demo](../../openspec/changes/archive/2026-11-25-add-server-play-demo/design.md) | Demo playback in `pentix-core`, background demo runs, standings, no UI | Accepted |
| 2026-11-26 | [add-glossary-and-decision-index](../../openspec/changes/archive/2026-11-26-add-glossary-and-decision-index/design.md) | Glossary at the repository root, decision index over the archive, project rule for the index row | Accepted |
| 2026-11-27 | [save-demo-game-sessions](../../openspec/changes/archive/2026-11-27-save-demo-game-sessions/design.md) | AI user per demo engine, user type, stored demo session logs with opening level and seed, guarded column migration | Accepted |
| 2026-11-27 | [optimize-sqlite-writes](../../openspec/changes/archive/2026-11-27-optimize-sqlite-writes/design.md) | SQLite write-ahead journal, normal synchronization, startup read-back, accepted durability window | Accepted |
| 2026-11-28 | [add-demo-run-game-breakdown](../../openspec/changes/archive/2026-11-28-add-demo-run-game-breakdown/design.md) | `engines` run totals with `total*` names and time per `1000` pieces, `games` with per-game standings and stored game id | Accepted |
| 2026-11-28 | [add-app-settings-and-storage-backup](../../openspec/changes/archive/2026-11-28-add-app-settings-and-storage-backup/design.md) | App settings file with the two storage paths, data file at `C:\db\pentix\pentix.db`, online backup named `<yyyyMMddHHmm>-pentix.db`, refused overwrite | Accepted |
| 2026-11-28 | [add-highscore-api](../../openspec/changes/archive/2026-11-28-add-highscore-api/design.md) | Persisted `high_scores` table with 1000 rows per AI/human type, startup memory cache, finished-session submissions, empty-table backfill from UUIDv7 dates, `GET /v1/high-scores?type=ai\|human` | Accepted |
| 2026-11-29 | [compact-game-session-storage](../../openspec/changes/archive/2026-11-29-compact-game-session-storage/design.md) | Compact game and session rows, schema version `2` reset, one log entry per played piece, demo log expansion helper | Accepted |
| 2026-11-29 | [add-server-api-versioning](../../openspec/changes/archive/2026-11-29-add-server-api-versioning/design.md) | One `/v1` path segment from `versionedPath`, document version `1.0.0`, route-derived `404` message | Accepted |
| 2026-11-29 | [add-high-score-game-details](../../openspec/changes/archive/2026-11-29-add-high-score-game-details/design.md) | `GET /v1/high-scores/{sessionId}` detail with the compact game line, per-piece actions, and best sessions | Accepted |
| 2026-11-29 | [adopt-compact-wire-forms](../../openspec/changes/archive/2026-11-29-adopt-compact-wire-forms/design.md) | Compact game and session bodies with a `cells` value, codecs in `pentix-core`, one `/v1` body per operation | Accepted |
| 2026-11-29 | [split-high-score-reads](../../openspec/changes/archive/2026-11-29-split-high-score-reads/design.md) | Four-position high-score list entry with a compact timestamp, statistics-only detail, and `GET /v1/games/{gameId}/replays` under the `Games` tag | Accepted |
| 2026-11-29 | [adopt-utc-datetimes](../../openspec/changes/archive/2026-11-29-adopt-utc-datetimes/design.md) | One UTC date form through `luxon` in `pentix-core`, strict stored-date read, instant ordering, UTC backup stamp, and a local display formatter | Accepted |
| 2026-11-30 | [add-structured-logging](../../openspec/changes/archive/2026-11-30-add-structured-logging/design.md) | One `ILogger` in `pentix-core`, a Pino adapter with stamped files, size rotation and count retention, request and lifecycle records, a `POST /v1/client-logs` batch sink, and an optional `logDirectory` | Accepted |
| 2026-11-30 | [extend-client-logging](../../openspec/changes/archive/2026-11-30-extend-client-logging/design.md) | `loglevel` as the browser level filter. The server echoes one page correlation id from `X-Correlation-ID` on every response. `correlationId` on every server record, an `onRecord` sink for `Sentry`, and a pure game and demo record table | Accepted |
| 2026-11-30 | [add-client-sentry](../../openspec/changes/archive/2026-11-30-add-client-sentry/design.md) | `@micro-sentry/browser` behind one `ClientErrorReporter` contract. Page tags, log records as breadcrumbs, an empty DSN as the off switch, and one `onDeliveryFailure` sink on the browser logger | Accepted |
| 2026-11-30 | [add-high-score-panel](../../openspec/changes/archive/2026-11-30-add-high-score-panel/design.md) | Right-panel toggle with the demo rail or the high-score table, `type=both` list read with a per-entry type, day-only date column, measured list height, and a read after each import | Accepted |
| 2026-11-30 | [import-finished-session](../../openspec/changes/archive/2026-11-30-import-finished-session/design.md) | One replay-verified import at `game-over`, reducer-owned player log, imported human logs carry `level`, and the import fills the human table | Accepted |
| 2026-12-01 | [polish-high-score-panel](../../openspec/changes/archive/2026-12-01-polish-high-score-panel/design.md) | Current-player row placed by score, one text color per row origin, toggle font matched to the table, opaque sticky header, and one plain-text server startup banner | Accepted |
| 2026-12-01 | [highlight-latest-score](../../openspec/changes/archive/2026-12-01-highlight-latest-score/design.md) | Newest human row marked by `achievedAt`, class `scores__row--latest`, amber tint and accent bar, AI rows never marked | Accepted |
| 2026-12-02 | [add-game-high-scores](../../openspec/changes/archive/2026-12-02-add-game-high-scores/design.md) | Game high-score dialog, game-scoped read with a 20-row per-user cap, app-wide loading overlay, removal of the four `/v1` piece-action endpoints. | Accepted |
| 2026-12-03 | [refactor-pentix-server](../../openspec/changes/archive/2026-12-03-refactor-pentix-server/design.md) | One owner per shared server rule: route parts, a route map keyed by the route config, the API version in `pentix-core`, one score order, and one fixture set for the suite | Accepted |
| 2026-12-03 | [refactor-pentix-client](../../openspec/changes/archive/2026-12-03-refactor-pentix-client/design.md) | One owner per shared client rule: the request helper, the endpoint owner, the environment read, the client id, the phase predicates, the level bounds, the piece geometry, the score surface, and one fixture set for the suite | Accepted |
| 2026-12-03 | [add-extra-levels](../../openspec/changes/archive/2026-12-03-add-extra-levels/design.md) | Extra levels `1` to `3` at `500`, `1000`, and `1500` pieces, a draw limited by mino count, the `9.1` to `9.3` label, and no stored field | Accepted |
| 2026-12-04 | [replay-high-score-games](../../openspec/changes/archive/2026-12-04-replay-high-score-games/design.md) | Replay target read keyed by session id, replay import naming its stored game, one-result-per-user replacement rule, and one overlay with a `3`/`2`/`1` countdown | Accepted |
| 2026-12-05 | [add-modal-view](../../openspec/changes/archive/2026-12-05-add-modal-view/design.md) | One modal view and one modal store for every popup, topmost-only Escape, and a `modalOpen` rule that keeps game keys out of the page. The change also deleted the high-score and session rows one time | Accepted |
| 2026-12-09 | [refine-demo-rail-layout](../../openspec/changes/archive/2026-12-09-refine-demo-rail-layout/design.md) | Four-engine default, count-driven rail layout fitted to the rail width and the main-column height, and a flat chooser with an info hint | Accepted |
| 2026-12-17 | [add-pentix-demo-engine](../../openspec/changes/archive/2026-12-17-add-pentix-demo-engine/design.md) | State-graph `pentix` engine with gap and deep well metrics, seven selection branches, last-tick rotation, `pentix` as main engine, and `delphi5` on the rail | Accepted |
| 2026-12-17 | [add-user-admin-flag](../../openspec/changes/archive/2026-12-17-add-user-admin-flag/design.md) | `User` `isAdmin` boolean in every user JSON answer, `users.is_admin` column with schema version `6`, additive migration, no request that sets `true`, and no UI control | Accepted |
| 2026-12-17 | [add-pause-overlay](../../openspec/changes/archive/2026-12-17-add-pause-overlay/design.md) | `Control` pause hotkey, `Space` resume, `demo-paused` phase that holds every demo board, pause overlay with an `isAdmin` board, and `Demo paused` and `Demo resumed` records | Accepted |
| 2026-12-18 | [add-demo-piece-history](../../openspec/changes/archive/2026-12-18-add-demo-piece-history/design.md) | Compact piece history of the main attract demo, `[pieceId, angleStep, row, column]` entries with cleared-line colours, `{"v":1,"e":[...]}` document, capture and reset rules, and no replay display | Accepted |
| 2026-12-18 | [add-demo-replay-controls](../../openspec/changes/archive/2026-12-18-add-demo-replay-controls/design.md) | Main demo replay record with baseline, applied action codes, and piece starts. `<`, `<<`, `>`, and `>>` controls on the demo pause admin board with piece-start checkpoints. The replay cursor changes only the view | Accepted |
| 2026-12-19 | [add-demo-analysis-copy](../../openspec/changes/archive/2026-12-19-add-demo-analysis-copy/design.md) | `Copy state` and `Copy AI task` buttons in the demo pause overlay. `Copy state` returns the plan input JSON at the selected piece start. `Copy AI task` returns the board, starting input, and final placement with the rule task | Accepted |
| 2026-12-20 | [refactor-pentix-branch-rules](../../openspec/changes/archive/2026-12-20-refactor-pentix-branch-rules/design.md) | Well column, shallow well, and deep well definitions. Signed `gapDecreaseCount` and `newGapCount` metrics. One ordered sub-branch list for every branch, branch pools that read `newGapCount`, and the branch 5 and 6 skip lists | Accepted |
| 2026-12-20 | [add-demo-benchmark-suite](../../openspec/changes/archive/2026-12-20-add-demo-benchmark-suite/design.md) | Frozen benchmark suite of `20` cases of `100` pieces under `benchmarks/demo-engine/`, pure benchmark module in `pentix-core`, runner script with `--engine-dir`, one append-only result file per engine, entry title `<date> - <branch>. <comment>` | Accepted |




## Standing decisions

A standing decision outlives its change, so `docs/foundation.md` states it in prose.

| Decision | Where it lives | Status |
| --- | --- | --- |
| `5Corner` keeps its empty `(0, 0)` rotation point for legacy parity | [foundation.md](../foundation.md#5corner-decision) | Accepted |
| Shared names are readable TypeScript names, not Delphi names | [foundation.md](../foundation.md#shared-piece-model) | Accepted |
| SQLite persistence uses the built-in `node:sqlite` module with no native dependency | [foundation.md](../foundation.md#persistence) | Accepted |
| The glossary is `GLOSSARY.md` at the repository root | [GLOSSARY.md](../../GLOSSARY.md) | Accepted |
| Ported agent skills are vendored in the repository, not installed by an upstream installer | [agent-skills.md](../agent-skills.md#update-model) | Accepted |


