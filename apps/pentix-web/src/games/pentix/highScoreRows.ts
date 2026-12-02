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

/** The state of the newest score read, shared by the panel and the dialog. */
export type ScoreReadState = 'idle' | 'loading' | 'ready' | 'failed'

/** The empty row list of a score read before its first answer. */
export const EMPTY_SCORE_ROWS: readonly HighScoreRow[] = Object.freeze([])

/** The three message lines one score surface shows. */
export interface ScoreStateTexts {
  readonly loading: string
  readonly empty: string
  readonly failed: string
}

/** Returns the one state line of a score table, or `undefined` for quiet. */
export function scoreStateLine(
  state: ScoreReadState,
  rowCount: number,
  texts: ScoreStateTexts,
): string | undefined {
  if (state === 'loading' && rowCount === 0) {
    return texts.loading
  }
  if (state === 'failed') {
    return texts.failed
  }
  if (state === 'ready' && rowCount === 0) {
    return texts.empty
  }

  return undefined
}

/**
 * Returns the origin class of one row, so each origin shows its own color. The
 * latest human row keeps its origin class and gains the latest marker.
 */
export function scoreRowClassName(
  row: HighScoreRow,
  isCurrent: boolean,
  isLatest: boolean,
): string {
  if (isCurrent) {
    return 'scores__row--current'
  }

  const origin = row.type === 'ai' ? 'scores__row--ai' : 'scores__row--human'

  return isLatest ? `${origin} scores__row--latest` : origin
}

/** Returns the name cell: the AI prefix, the current marker, or the name. */
export function scoreRowName(row: HighScoreRow, isCurrent: boolean): string {
  const name = row.type === 'ai' ? `AI: ${row.name}` : row.name

  return isCurrent ? `${name} (you)` : name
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
