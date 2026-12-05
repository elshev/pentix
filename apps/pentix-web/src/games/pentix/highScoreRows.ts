/** The one play glyph of a stored row, so both tables show the same icon. */
export const PLAY_GLYPH = '▶'

/** The compact label of the row action that opens one game's high scores. */
export const SCORE_OPEN_LABEL = '...'

/** The accessible names of the two action columns, which carry no visible text. */
export const SCORE_ACTION_HEADERS = Object.freeze({
  game: 'Game scores',
  play: 'Replay game',
})

/** The one title of a stored-row action that a running game blocks. */
export const SCORE_ACTION_DISABLED_TITLE = 'Finish the game to use this action'

/** The one compact read of a game dialog: both user types, filtered locally. */
export const GAME_SCORE_READ_TYPE = 'both'

/**
 * True when a stored row may open the high scores of its game. The running
 * player owns the board, and the current-player row has no stored game yet.
 */
export function canOpenGameScores(
  isCurrent: boolean,
  actionsDisabled: boolean,
): boolean {
  return !isCurrent && !actionsDisabled
}

/**
 * True while a player game owns the board, so a stored row offers no `Scores`
 * and no `Play` action. A replay would replace the running session without a
 * word, and a game read covers the board that the player is watching.
 */
export function scoreActionsDisabled(phase: GamePhase): boolean {
  return isPlayerPhase(phase)
}

/**
 * The row placement of the high-score table: the answer rows keep their order,
 * and the running player joins them at the rank that the current score earns.
 */
import type { HighScoreRow } from '../../api/highScores.ts'
import type { GamePhase } from '../../engine/gameReducer.ts'
import { isPlayerPhase } from '../../engine/phases.ts'

/** One row of the rendered table, with its origin marker. */
export interface RenderedScoreRow {
  readonly row: HighScoreRow
  /** True for the row of the running player session. */
  readonly isCurrent: boolean
}

/** The empty row list of a score read before its first answer. */
export const EMPTY_SCORE_ROWS: readonly HighScoreRow[] = Object.freeze([])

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
 * Returns the rows that the game dialog shows. The one `both` answer stays
 * cached, and the shared checkbox only chooses whether its AI rows are visible.
 */
export function visibleGameScoreRows(
  rows: readonly HighScoreRow[],
  showAiScores: boolean,
): readonly HighScoreRow[] {
  if (showAiScores) {
    return rows
  }

  return Object.freeze(rows.filter((row) => row.type === 'human'))
}

/**
 * True while the player session shows its own row. A finished game drops the row
 * at once, because the import stores the session under its own server id and the
 * stored row would sit beside the current row as a second row of one result.
 */
export function showsCurrentPlayerRow(phase: GamePhase): boolean {
  return isPlayerPhase(phase)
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
