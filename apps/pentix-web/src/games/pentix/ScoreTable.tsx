/** The score table shell, shared by the panel and the game dialog. */
import { memo, type Ref } from 'react'

import {
  latestHumanSessionId,
  type HighScoreRow,
} from '../../api/highScores.ts'
import {
  SCORE_ACTION_HEADERS,
  withCurrentPlayerRow,
} from './highScoreRows.ts'
import { ScoreRow } from './ScoreRow.tsx'

interface ScoreTableProps {
  readonly rows: readonly HighScoreRow[]
  /** The running player session as a row, or `undefined` outside one. */
  readonly currentRow?: HighScoreRow
  readonly label: string
  /** When present, the table carries the `Game` column and its action. */
  readonly onOpenGameScores?: (
    row: HighScoreRow,
    trigger: HTMLButtonElement,
  ) => void
  /** When present, the table carries the `Play` column and its action. */
  readonly onStartReplay?: (row: HighScoreRow) => void
  /** True while a player game runs, so no row offers an action. */
  readonly actionsDisabled?: boolean
  readonly currentRowRef?: Ref<HTMLTableRowElement>
}

function ScoreTableView({
  rows,
  currentRow,
  label,
  onOpenGameScores,
  onStartReplay,
  actionsDisabled = false,
  currentRowRef,
}: ScoreTableProps) {
  const placedRows = withCurrentPlayerRow(rows, currentRow)
  const latestSessionId = latestHumanSessionId(rows)

  return (
    <table className="scores__table" aria-label={label}>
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
          {onOpenGameScores === undefined ? null : (
            <th
              scope="col"
              className="scores__game"
              aria-label={SCORE_ACTION_HEADERS.game}
            />
          )}
          {onStartReplay === undefined ? null : (
            <th
              scope="col"
              className="scores__play"
              aria-label={SCORE_ACTION_HEADERS.play}
            />
          )}
        </tr>
      </thead>
      <tbody>
        {placedRows.map(({ row, isCurrent }, index) => (
          <ScoreRow
            key={row.sessionId}
            row={row}
            rank={index + 1}
            isCurrent={isCurrent}
            isLatest={!isCurrent && row.sessionId === latestSessionId}
            rowRef={isCurrent ? currentRowRef : undefined}
            actionsDisabled={actionsDisabled}
            onOpenGameScores={onOpenGameScores}
            onStartReplay={onStartReplay}
          />
        ))}
      </tbody>
    </table>
  )
}

/**
 * True when two renders draw the same table. The callbacks keep their identity
 * in the row render, and a game tick must not rebuild thousands of rows.
 */
function sameTableProps(
  previous: ScoreTableProps,
  next: ScoreTableProps,
): boolean {
  return (
    previous.rows === next.rows &&
    previous.currentRow === next.currentRow &&
    previous.label === next.label &&
    previous.actionsDisabled === next.actionsDisabled &&
    previous.currentRowRef === next.currentRowRef &&
    (previous.onOpenGameScores === undefined) ===
      (next.onOpenGameScores === undefined) &&
    (previous.onStartReplay === undefined) ===
      (next.onStartReplay === undefined)
  )
}

/** The memoized table shell. Game ticks skip it while its rows stay unchanged. */
export const ScoreTable = memo(ScoreTableView, sameTableProps)
