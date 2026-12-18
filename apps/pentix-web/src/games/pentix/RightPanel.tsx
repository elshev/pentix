/** The right panel: the demo-board rail or the high-score table, one at a time. */
import type { Dispatch } from 'react'

import type { HighScoreRow } from '../../api/highScores.ts'
import type { DemoBoardState, GameAction } from '../../engine/gameReducer.ts'
import { DemoBoard } from './DemoBoard.tsx'
import {
  demoRailColumnCount,
  demoRailRowCount,
} from './demoRailLayout.ts'
import { HighScoreTable } from './HighScoreTable.tsx'
import type { RightPanelId } from './rightPanel.ts'
import type { HighScoreRead } from './useHighScores.ts'

interface RightPanelProps {
  readonly panel: RightPanelId
  readonly onSelectPanel: (panel: RightPanelId) => void
  /** Opens the engine chooser from the toggle group. */
  readonly onOpenEngines: (trigger: HTMLButtonElement) => void
  readonly demoBoards: readonly DemoBoardState[]
  readonly dispatch: Dispatch<GameAction>
  /** True while the main board runs the attract demo, so a double-click swaps. */
  readonly canSwap: boolean
  /** True while the attract demo is paused, so every rail board holds. */
  readonly demoPaused: boolean
  readonly scores: HighScoreRead
  /** The running player session as a row, or `undefined` outside one. */
  readonly currentRow: HighScoreRow | undefined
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
 * The right column of the game screen. Both bodies stay mounted, so the rail
 * keeps auto-playing behind the table and returns with the sessions it had.
 * Only the selected body carries no `hidden` attribute.
 */
export function RightPanel({
  panel,
  onSelectPanel,
  onOpenEngines,
  demoBoards,
  dispatch,
  canSwap,
  demoPaused,
  scores,
  currentRow,
  showAiScores,
  onShowAiScoresChange,
  onOpenGameScores,
  onStartReplay,
  actionsDisabled,
}: RightPanelProps) {
  const columnCount = demoRailColumnCount(demoBoards.length)
  const rowCount = demoRailRowCount(demoBoards.length)

  return (
    <aside className="right-panel">
      <div className="right-panel__toggle" role="group" aria-label="Right panel">
        <button
          type="button"
          className="right-panel__button"
          aria-pressed={panel === 'demo-boards'}
          onClick={() => onSelectPanel('demo-boards')}
        >
          Demo boards
        </button>
        <button
          type="button"
          className="right-panel__button"
          aria-pressed={panel === 'high-scores'}
          onClick={() => onSelectPanel('high-scores')}
        >
          High scores
        </button>
        <button
          type="button"
          className="right-panel__button right-panel__button--engines"
          onClick={(event) => onOpenEngines(event.currentTarget)}
        >
          Engines
        </button>
      </div>
      <section
        className="demo-rail"
        aria-label="Demo boards"
        hidden={panel !== 'demo-boards'}
      >
        <div
          className="demo-rail__grid"
          data-column-count={columnCount}
          data-row-count={rowCount}
        >
          {demoBoards.map((board) => (
            <DemoBoard
              key={board.id}
              board={board}
              dispatch={dispatch}
              canSwap={canSwap}
              demoPaused={demoPaused}
            />
          ))}
        </div>
      </section>
      <div className="right-panel__scores" hidden={panel !== 'high-scores'}>
        <HighScoreTable
          state={scores.state}
          rows={scores.rows}
          currentRow={currentRow}
          visible={panel === 'high-scores'}
          showAiScores={showAiScores}
          onShowAiScoresChange={onShowAiScoresChange}
          onOpenGameScores={onOpenGameScores}
          onStartReplay={onStartReplay}
          actionsDisabled={actionsDisabled}
        />
      </div>
    </aside>
  )
}
