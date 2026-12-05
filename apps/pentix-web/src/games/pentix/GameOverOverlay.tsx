/** The game-over overlay: the result buttons and the sign-in hint of a guest. */
import type { Dispatch } from 'react'

import type { GameAction } from '../../engine/gameReducer.ts'
import { restartActionLabel, restartActionTitle } from './gameOverLabels.ts'

interface GameOverOverlayProps {
  /** True once the cooldown elapsed, so the buttons accept input. */
  readonly ready: boolean
  readonly dispatch: Dispatch<GameAction>
  /** True while the page holds no bearer token. */
  readonly isGuest: boolean
  /** True when the finished game started from a high-score replay. */
  readonly isReplay: boolean
  /** Opens the login dialog from the game-over screen. */
  readonly onLoginRequired: () => void
}

/**
 * The one game-over card. The buttons stay disabled until the cooldown ends, so
 * a key press left over from active play cannot start the next game.
 */
export function GameOverOverlay({
  ready,
  dispatch,
  isGuest,
  isReplay,
  onLoginRequired,
}: GameOverOverlayProps) {
  return (
    <div className="overlay overlay--soft">
      <div className="overlay__card">
        <p className="overlay__title">Game over</p>
        <div className="overlay__actions">
          <button
            type="button"
            className="overlay__button"
            title={restartActionTitle(isReplay)}
            disabled={!ready}
            onClick={() => dispatch({ type: 'restart' })}
          >
            {restartActionLabel(isReplay)}
          </button>
          <button
            type="button"
            className="overlay__button overlay__button--secondary"
            title="Demo (Space)"
            disabled={!ready}
            onClick={() => dispatch({ type: 'demo' })}
          >
            Demo
          </button>
        </div>
        {isGuest && (
          <div className="overlay__signin">
            <p className="overlay__hint">Sign in to save your score</p>
            <button
              type="button"
              className="overlay__button overlay__button--secondary"
              onClick={onLoginRequired}
            >
              Log in
            </button>
          </div>
        )}
      </div>
    </div>
  )
}