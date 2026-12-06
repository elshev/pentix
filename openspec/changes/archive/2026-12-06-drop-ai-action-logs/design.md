# Design: Store AI sessions as statistics, not action logs

## Context

`game_sessions` is the one durable session store. Today every row is a compact
action log: the opening `level`, the optional demo `seed_column`, and one
`|`-separated action string per played piece. `PentixGameLifecycle.load()` joins
each row with its game, expands a demo log into ticks, and replays the log to
rebuild a `PentixGameSession`. Every score read and every ranking then uses the
replayed `statistics`.

An AI session is written by `DemoRunService` or by an AI rail import. Nothing
replays that log afterwards: an AI replay always opens a fresh session on the
stored game. The log is therefore the largest stored value with no reader. A
human session is different: its log is the result, and replay reconstructs the
board and statistics exactly.

`apps/pentix-server/src/storage/sqlite.ts` writes the session rows, and the
in-memory store mirrors the same repository contract. The project has no
production data, so this change does not bump a schema version or carry a
migration step. The local dev database is recreated with the new table shape. The
browser client reads the replay target of a high-score row and plays the stored
game as a new session; a rail session sends its finished AI log through
`POST /v1/session-imports`.

Stakeholders are the server API owner, the storage owner, QA, and the operator
who owns the data file.

## Goals / Non-Goals

**Goals:**

- A finished AI session stores its statistics and status, and stores no action
  strings.
- Human sessions keep their current action-log storage and replay behavior.
- The high-score detail, game high scores, and replay target answer for an AI
  session without a log.
- A better AI replay replaces the AI user's older session result and high-score
  row through the existing score replacement rule.
- The store keeps one row per session, so ranking and delete keep one identity.
- No schema version bump and no migration code, because no production data
  exists.

**Non-Goals:**

- Replaying an AI session from a stored action log.
- Changing the browser replay flow or the import body.
- Storing a full board snapshot or every intermediate state for an AI session.
- Changing the human session log, its tick expansion, or its replay.
- Adding a new public endpoint or changing an existing response body.
- Keeping a second session table for AI results.

## Decisions

### D1. A statistics-only AI session stays in `game_sessions`

`game_sessions` gains `statistics TEXT` and `status TEXT`. For an AI row,
`statistics` holds the JSON form of `GameSessionStatistics`, `status` holds
`game-over`, `level` holds the opening level, and `actions` holds the empty
string. For a human row, both new columns stay null and `actions` keeps its
current value. The stored user type chooses which form a writer saves. The
loader classifies a row by a non-null `statistics` value, not by an empty action
string: an active human session also has an empty action string today.

Why: the session store already owns identity, ranking, and the delete used by
the replacement rule. A separate `ai_session_results` table would force every
ranking read to union two sources and the replacement rule to delete from two
session tables. Keeping one row keeps those rules small.

Alternative considered: reuse `high_scores` as the AI session store. Rejected,
because a game ranking must see a weak AI session that missed the global table,
and the high-score row carries no cleared-line, block, or action counts.

### D2. One summary type crosses the lifecycle boundary

`pentix-core` exports a session summary with `id`, `userId`, `gameId`, `status`,
`statistics`, and the optional opening `level` and `seedColumn`. A human session
can produce that summary from its replayed `PentixGameSession`; an AI row
produces it from the stored statistics. The lifecycle's stored-session record
holds the summary, the optional `SessionActionLog`, and the game.

Why: score reads need no board or active piece. One summary type lets a
statistics-only AI session and a replayed human session share the read paths.
The full `PentixGameSession` stays the type of a live session and of the replay
input, not the type of a durable result.

Alternative considered: rebuild a synthetic `PentixGameSession` for an AI row
with a dummy board and active piece. Rejected, because a consumer could read a
board that the store never held.

### D3. Human storage is unchanged

A human import and a live human session keep the action log as the durable
result. The loader replays that log, and the summary is derived from the
replay. The new `statistics` column stays null for a human row. The import body,
the tick expansion, and the replay rules do not change.

Why: the requirement is no human change. The log is also the only value that
reconstructs a human board, so it must keep its current form.

### D4. No migration code; the local store is recreated

`CREATE TABLE game_sessions` declares `status` and `statistics` directly. The
store writes schema version `3` as before. This change adds no `ALTER TABLE`
step, no version check, and no startup conversion. The developer deletes the
local dev data file so the next start creates it with the new columns.

Why: there is no production data to preserve. A versioned migration would add
code and tests for rows that cannot exist in a production install. Recreating the
local file is the one-time cleanup, and it removes every old AI action log with
the rest of the disposable state.

Alternative considered: an idempotent startup conversion. Rejected because it
still needs a column migration, and the old AI logs have no production value.

### D5. The replacement rule stores a result, not always a log

`recordReplayedSession` takes the summary and the optional log. It ranks the
existing sessions from their summaries. When the replay wins, it writes the
result first, submits the score row, then deletes the older result and row. An AI
replay writes the summary; a human replay writes the log and derives its
summary. A losing replay writes nothing.

Why: the replacement rule already owns the ordering that never deletes before a
replacement is durable. It only needs a write that can choose the result form.

### D6. The game replay read lists only human logs

`GET /v1/games/{gameId}/replays` returns the game and its finished sessions that
hold a log. A statistics-only AI session is skipped, which matches the existing
rule that a session without a log does not enter that list. The high-score detail
and game reads include the AI summary, and the AI row's replay target still
returns its game and opening level.

Why: the endpoint exists to return per-piece actions. An AI row has no actions
to return, and the AI replay already starts from the replay target. The response
shape and the client contract stay unchanged.

### D7. The statistics value is validated on load

A statistics value that is not valid JSON of the statistics shape fails the load
with a `StorageError` that names the session id. The schema has no migration
step, so a row written by this build is the only row shape the reader accepts.

Why: the store still needs to reject a corrupt local file with a clear message,
and a codec keeps the write and read shapes in step.

## Flows

### AI session finish

```text
DemoRunService / AI import
        |
        | replay the action log (already in memory)
        v
  finished PentixGameSession + statistics
        |
        | AI user? yes
        v
  GameSessionRepository.saveResult(summary)
        |
        v
  HighScoreService.submit(score)
        |
        v
  lifecycle.retainResult(summary, game)
```

A human import follows the same flow, but takes the `save` branch and keeps its
`SessionActionLog`.

### Load

```text
PentixGameLifecycle.load
        |
        v
  users.load + seed AI users
        |
        v
  games.load
        |
        v
  sessions.load  ----> statistics row? ----> retain result
        |
        +--> action log row ----> replay -> retain full session + log + result
```

### AI replay of a stored game

```text
Browser                     PentixServer
  |                               |
  | GET /high-scores/S/replay     |
  |------------------------------>|  summary + game + opening level
  |<------------------------------|
  | start a fresh session on game |
  | rail AI plays the stored game |
  | POST /session-imports        |
  |  engineId + gameId + pieces   |
  |------------------------------>|  replay -> summary
  |                              |  better score? save summary + row, delete older
  |<------------------------------|  stored true/false
```

## Risks / Trade-offs

- **[A read expects a board for an AI session]** → The stored-session record
  exposes a summary, and only a live or replayed human session exposes a full
  `PentixGameSession`. Score and replay-target reads never need the board.
- **[The game replay endpoint loses AI rows]** → The response shape does not
  change. The client already replays an AI row from its replay target, and the
  game is still returned for a human start.
- **[A corrupt statistics value breaks startup]** → The codec rejects it with a
  `StorageError` that names the session id, as the action loader already does
  for a corrupt log.
- **[Statistics and high-score row drift]** → The result write happens before
  the score submit, and the replacement deletes the older rows only after both
  writes succeed, preserving the current replacement order.

## One-Time Local Reset

1. Stop the local server.
2. Delete the local dev data file. This removes every old AI action log.
3. Start the new build. The first open creates `game_sessions` with `status` and
   `statistics`; every other table is created empty too.
4. Verify that `GET /v1/high-scores`, one AI detail, one AI game read, and one AI
   replay target answer, and that a demo run and an AI import still write one
   row.
5. Roll back by reverting the build and deleting the local data file again.
