/** One rendered score row, shared by the panel table and the game dialog. */
import type { Ref } from 'react'

import type { HighScoreRow } from '../../api/highScores.ts'
import { formatLocalDateTime, LOCAL_DATE_FORMAT } from '../../time/format.ts'
import { scoreRowClassName, scoreRowName } from './highScoreRows.ts'

interface ScoreRowProps {
  readonly row: HighScoreRow
  readonly rank: number
  readonly isCurrent: boolean
  readonly isLatest: boolean
  /** When present, the row carries the `Scores` action of the panel table. */
  readonly onOpenGameScores?: (
    row: HighScoreRow,
    trigger: HTMLButtonElement,
  ) => void
  readonly rowRef?: Ref<HTMLTableRowElement>
}

export function ScoreRow({
  row,
  rank,
  isCurrent,
  isLatest,
  onOpenGameScores,
  rowRef,
}: ScoreRowProps) {
  return (
    <tr
      ref={rowRef}
      className={scoreRowClassName(row, isCurrent, isLatest)}
      title={isLatest ? 'Latest score' : undefined}
      aria-current={isCurrent ? 'true' : undefined}
    >
      <td className="scores__rank">{rank}</td>
      <td>{scoreRowName(row, isCurrent)}</td>
      <td className="scores__score">{row.score}</td>
      <td>{formatLocalDateTime(row.achievedAt, LOCAL_DATE_FORMAT)}</td>
      {onOpenGameScores === undefined ? null : (
        <td className="scores__game">
          {isCurrent ? null : (
            <button
              type="button"
              className="scores__row-button"
              aria-label={`Game scores for ${row.name}`}
              onClick={(event) =>
                onOpenGameScores(row, event.currentTarget)
              }
            >
              Scores
            </button>
          )}
        </td>
      )}
    </tr>
  )
}
