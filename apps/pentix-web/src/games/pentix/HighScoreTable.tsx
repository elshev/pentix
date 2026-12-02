/** The high-score panel: the `AI` checkbox, one state line, and the table. */
import { useEffect, useRef } from 'react'

import type { HighScoreRow } from '../../api/highScores.ts'
import {
  scoreStateLine,
  type ScoreStateTexts,
} from './highScoreRows.ts'
import { ScoreTable } from './ScoreTable.tsx'
import type { HighScoreReadState } from './useHighScores.ts'

/** The three messages of the panel table. */
const PANEL_STATE_TEXTS: ScoreStateTexts = Object.freeze({
  loading: 'Loading high scores…',
  empty: 'No scores yet.',
  failed: 'High scores are unavailable.',
})

interface HighScoreTableProps {
  readonly state: HighScoreReadState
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
        <ScoreTable
          rows={rows}
          currentRow={currentRow}
          label="High scores"
          onOpenGameScores={onOpenGameScores}
          currentRowRef={currentRowRef}
        />
      </div>
    </div>
  )
}
