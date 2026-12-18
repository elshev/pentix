/** The pause card: title, Resume, the hotkey hint, and the admin board. */
import type { PentixGameSession } from '#pentix/core'

import type { GamePhase } from '../../engine/gameReducer.ts'
import { PHASE_LABELS } from '../../engine/phases.ts'
import { BoardView } from './BoardView.tsx'

interface PauseOverlayProps {
  readonly phase: GamePhase
  /** The main board's frozen session. */
  readonly session: PentixGameSession
  /** The name of the main board's occupant. */
  readonly boardName: string
  /** True for an admin user, who sees the main board in the card. */
  readonly isAdmin?: boolean
  readonly onResume: () => void
}

/**
 * Covers the board stage while a player game or the attract demo is paused.
 * The admin board reads the frozen session and records no action, so a later
 * step-by-step replay can render its steps on the same board.
 */
export function PauseOverlay({
  phase,
  session,
  boardName,
  isAdmin = false,
  onResume,
}: PauseOverlayProps) {
  const title = phase === 'demo-paused' ? 'Demo paused' : 'Paused'

  return (
    <div className="overlay">
      <div className="overlay__card overlay__card--pause">
        <p className="overlay__title">{title}</p>
        <button
          type="button"
          className="overlay__button"
          title="Resume (Space)"
          onClick={onResume}
        >
          Resume
        </button>
        <p className="pause-overlay__hint">Space resumes · Ctrl pauses</p>
        {isAdmin ? (
          <div
            className="pause-overlay__board"
            role="img"
            aria-label={`${boardName} ${PHASE_LABELS[phase]}`}
          >
            <BoardView session={session} compact />
          </div>
        ) : null}
      </div>
    </div>
  )
}
