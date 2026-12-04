/** The modal game high-score dialog: one game, at most twenty rows. */
import { useEffect, useRef } from 'react'

import { PLAY_GLYPH, SCORE_ACTION_DISABLED_TITLE } from './highScoreRows.ts'
import { ScoreFilter } from './ScoreFilter.tsx'
import { ScoreStateLine } from './ScoreStateLine.tsx'
import {
  GAME_STATE_TEXTS,
  scoreStateLine,
} from './scoreStateTexts.ts'
import { ScoreTable } from './ScoreTable.tsx'
import type { GameHighScoreRead } from './useGameHighScores.ts'

interface GameHighScoreDialogProps {
  /** The newest game read: its state, rows, and game identity. */
  readonly scores: GameHighScoreRead
  /** The button that opened the dialog. Focus returns here on close. */
  readonly returnFocusTo: HTMLElement | null
  /** The name of the row that opened the dialog, for the `Play` label. */
  readonly replayName: string
  readonly showAiScores: boolean
  readonly onShowAiScoresChange: (next: boolean) => void
  /** True while a player game runs, so the dialog offers no replay. */
  readonly actionsDisabled: boolean
  /** Starts the replay of this game. One game serves every row, so one control. */
  readonly onStartReplay: () => void
  readonly onClose: () => void
}

/**
 * The game dialog. It keeps the board mounted, moves focus in on open, and
 * returns focus to the row button on close.
 */
export function GameHighScoreDialog({
  scores,
  returnFocusTo,
  replayName,
  showAiScores,
  onShowAiScoresChange,
  actionsDisabled,
  onStartReplay,
  onClose,
}: GameHighScoreDialogProps) {
  const { state, rows } = scores
  const closeRef = useRef<HTMLButtonElement>(null)
  // A `Play` press starts a game behind the replay overlay, so focus must not
  // return to the row button that could then take a stray key press.
  const skipFocusReturn = useRef(false)
  const line = scoreStateLine(state, rows.length, GAME_STATE_TEXTS)

  useEffect(() => {
    const previous =
      returnFocusTo ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : undefined)
    closeRef.current?.focus()

    return () => {
      if (!skipFocusReturn.current) {
        previous?.focus()
      }
    }
  }, [returnFocusTo])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])
  function startReplay(): void {
    skipFocusReturn.current = true
    onStartReplay()
  }



  return (
    <div className="game-scores">
      <div
        className="game-scores__card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-scores-title"
      >
        <div className="game-scores__header">
          <h2 className="game-scores__title" id="game-scores-title">
            Game high scores
          </h2>
          <div className="game-scores__actions">
            <button
              type="button"
              className="game-scores__close game-scores__play"
              aria-label={`Replay the game of ${replayName}`}
              title={
                actionsDisabled ? SCORE_ACTION_DISABLED_TITLE : undefined
              }
              disabled={actionsDisabled}
              onClick={startReplay}
            >
              <span aria-hidden="true">{PLAY_GLYPH}</span> Play
            </button>
            <button
              ref={closeRef}
              type="button"
              className="game-scores__close"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
        <ScoreFilter
          showAiScores={showAiScores}
          onChange={onShowAiScoresChange}
        />
        <ScoreStateLine text={line} />
        <div className="game-scores__scroll">
          <div className="scores__scroll">
            <ScoreTable rows={rows} label="Game high scores" />
          </div>
        </div>
      </div>
    </div>
  )
}
