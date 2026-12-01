/** The high-score panel: the `AI` checkbox, one state line, and the table. */
import { useEffect, useRef } from 'react'

import {
  latestHumanSessionId,
  type HighScoreRow,
} from '../../api/highScores.ts'
import { formatLocalDateTime, LOCAL_DATE_FORMAT } from '../../time/format.ts'
import { withCurrentPlayerRow } from './highScoreRows.ts'
import type { HighScoreReadState } from './useHighScores.ts'

interface HighScoreTableProps {
  readonly state: HighScoreReadState
  readonly rows: readonly HighScoreRow[]
  /** The running player session as a row, or `undefined` outside one. */
  readonly currentRow: HighScoreRow | undefined
  /** True while the panel body is on screen. */
  readonly visible: boolean
  readonly showAiScores: boolean
  readonly onShowAiScoresChange: (next: boolean) => void
}

/** Returns the origin class of one row, so each origin shows its own color. */
function rowClassName(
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

/** Returns the name cell: the AI prefix, the current marker, or the plain name. */
function nameCell(row: HighScoreRow, isCurrent: boolean): string {
  const name = row.type === 'ai' ? `AI: ${row.name}` : row.name

  return isCurrent ? `${name} (you)` : name
}

/** Returns the one line above the table, or `undefined` for a quiet panel. */
function stateLine(
  state: HighScoreReadState,
  rowCount: number,
): string | undefined {
  if (state === 'loading' && rowCount === 0) {
    return 'Loading high scores…'
  }
  if (state === 'failed') {
    return 'High scores are unavailable.'
  }
  if (state === 'ready' && rowCount === 0) {
    return 'No scores yet.'
  }

  return undefined
}

/**
 * The one table of the right panel. The `AI` checkbox is its only control, so a
 * visitor reads the human rows or both tables. A row is never a button.
 */
export function HighScoreTable({
  state,
  rows,
  currentRow,
  visible,
  showAiScores,
  onShowAiScoresChange,
}: HighScoreTableProps) {
  const line = stateLine(state, rows.length)
  const placedRows = withCurrentPlayerRow(rows, currentRow)
  const latestSessionId = latestHumanSessionId(rows)
  const currentRowRef = useRef<HTMLTableRowElement>(null)
  const currentSessionId = currentRow?.sessionId

  // The player starts at the last rank, so a new game scrolls the list to that
  // row. A panel that opens during the game shows the row as well. A score
  // change leaves the scroll position alone, so the operator keeps the view.
  useEffect(() => {
    if (!visible || currentSessionId === undefined) {
      return
    }

    currentRowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [visible, currentSessionId])

  return (
    <div className="scores">
      <label className="scores__filter">
        <input
          type="checkbox"
          checked={showAiScores}
          onChange={(event) => onShowAiScoresChange(event.target.checked)}
        />
        AI
      </label>
      {line === undefined ? null : (
        <p className="scores__state" aria-live="polite">
          {line}
        </p>
      )}
      <div className="scores__scroll">
        <table className="scores__table" aria-label="High scores">
          <thead>
            <tr>
              <th scope="col" className="scores__rank">
                Rank
              </th>
              <th scope="col">Name</th>
              <th scope="col" className="scores__score">
                Score
              </th>
              <th scope="col">Date</th>
            </tr>
          </thead>
          <tbody>
            {placedRows.map(({ row, isCurrent }, index) => {
              const isLatest =
                !isCurrent && row.sessionId === latestSessionId

              return (
                <tr
                  key={row.sessionId}
                  ref={isCurrent ? currentRowRef : undefined}
                  className={rowClassName(row, isCurrent, isLatest)}
                  title={isLatest ? 'Latest score' : undefined}
                  aria-current={isCurrent ? 'true' : undefined}
                >
                  <td className="scores__rank">{index + 1}</td>
                  <td>{nameCell(row, isCurrent)}</td>
                  <td className="scores__score">{row.score}</td>
                  <td>{formatLocalDateTime(row.achievedAt, LOCAL_DATE_FORMAT)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
