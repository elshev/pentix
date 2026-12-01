/**
 * The row placement of the high-score table: the answer rows keep their order,
 * and the running player joins them at the rank that the current score earns.
 */
import type { HighScoreRow } from '../../api/highScores.ts'
import type { GamePhase } from '../../engine/gameReducer.ts'

/** One row of the rendered table, with its origin marker. */
export interface RenderedScoreRow {
  readonly row: HighScoreRow
  /** True for the row of the running player session. */
  readonly isCurrent: boolean
}

/**
 * True while the player session shows its own row. A finished game drops the row
 * at once, because the import stores the session under its own server id and the
 * stored row would sit beside the current row as a second row of one result.
 */
export function showsCurrentPlayerRow(phase: GamePhase): boolean {
  return phase === 'playing' || phase === 'paused'
}

function answerRow(row: HighScoreRow): RenderedScoreRow {
  return { row, isCurrent: false }
}

/**
 * Places the current-player row before the first answer row with a lower score.
 * The answer rows keep their order, and an answer row of the same session id
 * replaces the current row, so the table never shows one session twice.
 */
export function withCurrentPlayerRow(
  rows: readonly HighScoreRow[],
  currentRow: HighScoreRow | undefined,
): readonly RenderedScoreRow[] {
  if (
    currentRow === undefined ||
    rows.some((row) => row.sessionId === currentRow.sessionId)
  ) {
    return Object.freeze(rows.map(answerRow))
  }

  const lowerAt = rows.findIndex((row) => row.score < currentRow.score)
  const insertAt = lowerAt === -1 ? rows.length : lowerAt

  return Object.freeze([
    ...rows.slice(0, insertAt).map(answerRow),
    Object.freeze({ row: currentRow, isCurrent: true }),
    ...rows.slice(insertAt).map(answerRow),
  ])
}
