/** The high-score panel: the `AI` checkbox, one state line, and the table. */
import { useEffect, useRef } from 'react'

import type { HighScoreRow } from '../../api/highScores.ts'
import { ScoreFilter } from './ScoreFilter.tsx'
import { ScoreStateLine } from './ScoreStateLine.tsx'
import {
  PANEL_STATE_TEXTS,
  scoreStateLine,
} from './scoreStateTexts.ts'
import { ScoreTable } from './ScoreTable.tsx'
import type { ScoreReadState } from './useScoreRead.ts'

interface HighScoreTableProps {
  readonly state: ScoreReadState
  readonly rows: readonly HighScoreRow[]
  /** The running player session as a row, or `undefined` outside one. */
  readonly currentRow: HighScoreRow | undefined
  /** True while the panel body is on screen. */
  readonly visible: boolean
  readonly showAiScores: boolean
  readonly onShowAiScoresChange: (next: boolean) => void
  /** Opens the game high scores of one stored row. */
  readonly onOpenGameScores: (
    row: HighScoreRow,
    trigger: HTMLButtonElement,
  ) => void
  /** Starts the replay of the game of one stored row. */
  readonly onStartReplay: (row: HighScoreRow) => void
  /** True while a player game runs, so no row offers an action. */
  readonly actionsDisabled: boolean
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
  onOpenGameScores,
  onStartReplay,
  actionsDisabled,
}: HighScoreTableProps) {
  const line = scoreStateLine(state, rows.length, PANEL_STATE_TEXTS)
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
      <ScoreFilter
        showAiScores={showAiScores}
        onChange={onShowAiScoresChange}
      />
      <ScoreStateLine text={line} />
      <div className="scores__scroll">
        <ScoreTable
          rows={rows}
          currentRow={currentRow}
          label="High scores"
          onOpenGameScores={onOpenGameScores}
          onStartReplay={onStartReplay}
          actionsDisabled={actionsDisabled}
          currentRowRef={currentRowRef}
        />
      </div>
    </div>
  )
}
