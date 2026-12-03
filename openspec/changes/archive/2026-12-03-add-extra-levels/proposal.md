## Why

A session stops at level 9, so a long game stops getting harder. A player who
locks 500 pieces has no goal beyond the score. The one-mino and two-mino pieces
stay in the draw, so the late board stays easy to fill. Three extra levels give
the late game a harder piece set.

## What Changes

- Three extra levels follow level 9. Extra level 1 starts at 500 locked pieces,
  extra level 2 starts at 1000 locked pieces, and extra level 3 starts at 1500
  locked pieces.
- An extra level removes the small pieces from the draw. Extra level 1 removes
  every one-mino piece. Extra level 2 removes every one-mino and two-mino piece.
  Extra level 3 removes every one-mino, two-mino, and three-mino piece.
- The extra level SHALL NOT shorten the tick interval, and it SHALL NOT change
  the score multiplier. Both keep their level 9 values. The extra level changes
  the piece set alone.
- The client SHALL show an extra level as `9.1`, `9.2`, or `9.3`.
- A player SHALL NOT start a session at an extra level, and the controls SHALL
  NOT raise the level to an extra level.
- The engine SHALL derive the extra level from `statistics.blocks`. No session
  snapshot, session log, storage row, or API body gains a field. The wire
  contract, the storage schema, and the import contract keep their form.

## Capabilities

### New Capabilities

None. The level rules stay in `gameplay-mechanics`.

### Modified Capabilities

- `gameplay-mechanics`: the three extra levels, their locked-piece thresholds,
  their piece set, and the unchanged tick interval and score multiplier.
- `browser-gameplay`: the level readout shows an extra level as `9.1`, and the
  level buttons cannot reach an extra level.
- `client-structure`: the client reads the level label from `pentix-core`
  instead of composing the fraction itself.

## Impact

- `packages/pentix-core/src/session.ts`: the threshold table, the extra-level
  rule, the piece-set rule, the level label, and the spawn advance that carries
  the allowed piece ids.
- `packages/pentix-core/src/game.ts`: `ensurePentixGamePieceAtIndex` and the
  piece selector accept an optional allowed piece-id list.
- `packages/pentix-core/src/session-engine.ts`: `settle` derives the extra level
  and passes the allowed piece ids to the spawn.
- `apps/pentix-web/src/engine/levelReadout.ts` (new): the one readout text of the
  client, which delegates the label to `pentix-core`.
- `apps/pentix-web/src/games/pentix/Controls.tsx`, `Game.tsx`, and
  `apps/pentix-web/src/App.css`: the level readout.
- `tests/pentix-core.test.mjs` and `tests/pentix-web.test.mjs`: new cases and the
  changed level readout.
- `GLOSSARY.md`: the term `Extra level`. `README.md` and `docs/foundation.md`
  gain one level sentence each. `README.md` points at the glossary entry instead
  of repeating it.
- Dependencies: none. Storage: no migration. API: no change. Documentation: the
  three files above, because the API reference states no level rule.
- Affected teams: the `pentix-core` owner, the browser client owner, QA for the
  two test files, and the documentation owner.

## Rollback plan

1. Revert the change commit and rebuild both applications.
2. No stored value holds an extra level, because the rule derives it from
   `statistics.blocks`. The reverted build reads every game, session, high-score
   row, and log without a conversion.
3. A stored session that reached an extra level keeps its `blocks` value. The
   reverted build replays its log at level 9 and draws a piece only when the log
   holds no id for that position. An import carries every id, so its replay
   answers the recorded score.
4. The deploy needs no data restore and no backup.
