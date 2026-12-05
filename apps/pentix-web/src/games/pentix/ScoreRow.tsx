/** One rendered score row, shared by the panel table and the game dialog. */
import { useRef, type MouseEvent, type Ref } from 'react'

import type { HighScoreRow } from '../../api/highScores.ts'
import { formatLocalDateTime, LOCAL_DATE_FORMAT } from '../../time/format.ts'
import {
  canOpenGameScores,
  PLAY_GLYPH,
  SCORE_ACTION_DISABLED_TITLE,
  SCORE_OPEN_LABEL,
  scoreRowClassName,
  scoreRowName,
} from './highScoreRows.ts'

interface ScoreRowProps {
  readonly row: HighScoreRow
  readonly rank: number
  readonly isCurrent: boolean
  readonly isLatest: boolean
  /** True while a player game runs, so the row offers no action. */
  readonly actionsDisabled?: boolean
  /** When present, the row carries the `...` action of the panel table. */
  readonly onOpenGameScores?: (
    row: HighScoreRow,
    trigger: HTMLButtonElement,
  ) => void
  /** When present, the row carries the `Play` action of a stored row. */
  readonly onStartReplay?: (row: HighScoreRow) => void
  readonly rowRef?: Ref<HTMLTableRowElement>
}

export function ScoreRow({
  row,
  rank,
  isCurrent,
  isLatest,
  actionsDisabled = false,
  onOpenGameScores,
  onStartReplay,
  rowRef,
}: ScoreRowProps) {
  const openScoresRef = useRef<HTMLButtonElement>(null)
  const disabledTitle = actionsDisabled
    ? SCORE_ACTION_DISABLED_TITLE
    : undefined
  const opensGameScores = canOpenGameScores(isCurrent, actionsDisabled)

  function openFromRow(event: MouseEvent<HTMLTableRowElement>): void {
    if (
      !opensGameScores ||
      onOpenGameScores === undefined ||
      openScoresRef.current === null
    ) {
      return
    }
    if (event.target instanceof Element && event.target.closest('button')) {
      return
    }

    onOpenGameScores(row, openScoresRef.current)
  }

  return (
    <tr
      ref={rowRef}
      className={scoreRowClassName(row, isCurrent, isLatest)}
      title={isLatest ? 'Latest score' : undefined}
      aria-current={isCurrent ? 'true' : undefined}
      onDoubleClick={
        onOpenGameScores === undefined ? undefined : openFromRow
      }
    >
      <td className="scores__rank">{rank}</td>
      <td>{scoreRowName(row, isCurrent)}</td>
      <td className="scores__score">{row.score}</td>
      <td>{formatLocalDateTime(row.achievedAt, LOCAL_DATE_FORMAT)}</td>
      {onOpenGameScores === undefined ? null : (
        <td className="scores__game">
          {isCurrent ? null : (
            <button
              ref={openScoresRef}
              type="button"
              className="scores__row-button"
              aria-label={`Game scores for ${row.name}`}
              title={disabledTitle}
              disabled={actionsDisabled}
              onClick={(event) =>
                onOpenGameScores(row, event.currentTarget)
              }
            >
              {SCORE_OPEN_LABEL}
            </button>
          )}
        </td>
      )}
      {onStartReplay === undefined ? null : (
        <td className="scores__play">
          {isCurrent ? null : (
            <button
              type="button"
              className="scores__row-button scores__play-button"
              aria-label={`Replay the game of ${row.name}`}
              title={disabledTitle}
              disabled={actionsDisabled}
              onClick={() => onStartReplay(row)}
            >
              <span aria-hidden="true">{PLAY_GLYPH}</span>
            </button>
          )}
        </td>
      )}
    </tr>
  )
}
