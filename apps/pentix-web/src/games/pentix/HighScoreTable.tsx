/** The high-score panel: the `AI` checkbox, one state line, and the table. */
import type { HighScoreRow } from '../../api/highScores.ts'
import { formatLocalDateTime, LOCAL_DATE_FORMAT } from '../../time/format.ts'
import type { HighScoreReadState } from './useHighScores.ts'

interface HighScoreTableProps {
  readonly state: HighScoreReadState
  readonly rows: readonly HighScoreRow[]
  readonly showAiScores: boolean
  readonly onShowAiScoresChange: (next: boolean) => void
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
  showAiScores,
  onShowAiScoresChange,
}: HighScoreTableProps) {
  const line = stateLine(state, rows.length)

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
            {rows.map((row, index) => (
              <tr key={row.sessionId}>
                <td className="scores__rank">{index + 1}</td>
                <td>{row.type === 'ai' ? `AI: ${row.name}` : row.name}</td>
                <td className="scores__score">{row.score}</td>
                <td>{formatLocalDateTime(row.achievedAt, LOCAL_DATE_FORMAT)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
