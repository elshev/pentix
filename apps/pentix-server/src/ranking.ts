/**
 * The one order of a score list: the higher score first, then the earlier
 * achievement, then the smaller row id.
 *
 * The stored table, the ranked game sessions, and the tie-break of a demo
 * standing all read this module, so a new rank field is one edit.
 */
import { compareUtcDates } from '#pentix/core'

/** The values that one rank compares. */
export interface RankedRow {
  readonly score: number
  readonly achievedAt: string
  /** The id that breaks a full tie, such as a session id. */
  readonly rowId: string
}

/** Orders two text values, so a tie never depends on the input order. */
export function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** Orders two ranked rows: score, then achievement date, then row id. */
export function compareRankedRows(a: RankedRow, b: RankedRow): number {
  return (
    b.score - a.score ||
    compareUtcDates(a.achievedAt, b.achievedAt) ||
    compareText(a.rowId, b.rowId)
  )
}
