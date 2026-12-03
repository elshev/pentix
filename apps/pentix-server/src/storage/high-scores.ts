import type { HighScoreEntry } from './entities.js'
import { compareRankedRows } from '../ranking.js'

/**
 * Orders two high-score rows: the higher score first, then the earlier
 * achievement, then the smaller session id. The total order keeps a table
 * stable across a reload and a backfill.
 */
export function compareHighScoreEntries(
  a: HighScoreEntry,
  b: HighScoreEntry,
): number {
  return compareRankedRows(
    { score: a.score, achievedAt: a.achievedAt, rowId: a.sessionId },
    { score: b.score, achievedAt: b.achievedAt, rowId: b.sessionId },
  )
}

/** Sorts the rows and keeps the first `tableLimit` of them. */
export function orderHighScoreEntries(
  entries: readonly HighScoreEntry[],
  tableLimit: number,
): readonly HighScoreEntry[] {
  return [...entries].sort(compareHighScoreEntries).slice(0, tableLimit)
}
