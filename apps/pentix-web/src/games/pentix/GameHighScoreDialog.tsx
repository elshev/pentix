/** The modal game high-score dialog: one game, at most twenty rows. */
import { useEffect, useRef } from 'react'

import {
  scoreStateLine,
  type ScoreStateTexts,
} from './highScoreRows.ts'
import { ScoreTable } from './ScoreTable.tsx'
import type { GameHighScoreRead } from './useGameHighScores.ts'

interface GameHighScoreDialogProps {
  /** The newest game read: its state, rows, and game identity. */
  readonly scores: GameHighScoreRead
  /** The button that opened the dialog. Focus returns here on close. */
  readonly returnFocusTo: HTMLElement | null
  readonly showAiScores: boolean
  readonly onShowAiScoresChange: (next: boolean) => void
  readonly onClose: () => void
}

/** The three messages of the dialog table. */
const GAME_STATE_TEXTS: ScoreStateTexts = Object.freeze({
  loading: 'Loading game high scores…',
  empty: 'No scores yet.',
  failed: 'Game high scores are unavailable.',
})

/**
 * The game dialog. It keeps the board mounted, moves focus in on open, and
 * returns focus to the row button on close.
 */
export function GameHighScoreDialog({
  scores,
  returnFocusTo,
  showAiScores,
  onShowAiScoresChange,
  onClose,
}: GameHighScoreDialogProps) {
  const { state, rows } = scores
  const closeRef = useRef<HTMLButtonElement>(null)
  const line = scoreStateLine(state, rows.length, GAME_STATE_TEXTS)

  useEffect(() => {
    const previous =
      returnFocusTo ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : undefined)
    closeRef.current?.focus()

    return () => {
      previous?.focus()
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
          <button
            ref={closeRef}
            type="button"
            className="game-scores__close"
            onClick={onClose}
          >
            Close
          </button>
        </div>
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
        <div className="game-scores__scroll">
          <div className="scores__scroll">
            <ScoreTable rows={rows} label="Game high scores" />
          </div>
        </div>
      </div>
    </div>
  )
}
