/** On-screen buttons that dispatch game actions, including the level selector. */
import type { Dispatch } from 'react'

import {
  MAX_LEVEL,
  MIN_LEVEL,
  type GameAction,
  type GamePhase,
} from '../../engine/gameReducer.ts'
import { levelReadout } from '../../engine/levelReadout.ts'
import { isPausePhase, isPlayerPhase } from '../../engine/phases.ts'

interface ControlsProps {
  readonly phase: GamePhase
  /** Current session level, highlighted in the level selector. */
  readonly level: number
  /** Extra level of the session, shown beside the level buttons. */
  readonly extraLevel: number
  readonly dispatch: Dispatch<GameAction>
}

const LEVELS = Array.from(
  { length: MAX_LEVEL - MIN_LEVEL + 1 },
  (_, index) => MIN_LEVEL + index,
)

export function Controls({ phase, level, extraLevel, dispatch }: ControlsProps) {
  const playDisabled = phase !== 'playing'
  const paused = isPausePhase(phase)
  const pauseDisabled = phase !== 'playing' && phase !== 'demo' && !paused
  // During a player game the engine owns the level, so only raising it is
  // allowed. In the demo a level retunes the live session and on the game-over
  // screen it starts that level.
  const levelLocked = isPlayerPhase(phase)

  return (
    <div className="controls" aria-label="Game controls">
      <div className="controls__row">
        <button
          type="button"
          className="control-button"
          onClick={() => dispatch({ type: 'move', direction: 'left' })}
          disabled={playDisabled}
        >
          ◀
        </button>
        <button
          type="button"
          className="control-button control-button--wide"
          onClick={() => dispatch({ type: 'rotate' })}
          disabled={playDisabled}
        >
          ⟳ Rotate
        </button>
        <button
          type="button"
          className="control-button"
          onClick={() => dispatch({ type: 'move', direction: 'right' })}
          disabled={playDisabled}
        >
          ▶
        </button>
      </div>
      <div className="controls__row">
        <button
          type="button"
          className="control-button control-button--wide"
          onClick={() => dispatch({ type: 'drop' })}
          disabled={playDisabled}
        >
          Hard drop
        </button>
      </div>
      <div className="controls__levels" role="group" aria-label="Level">
        <span className="controls__level-readout">
          {levelReadout(level, extraLevel)}
        </span>
        {LEVELS.map((option) => (
          <button
            key={option}
            type="button"
            className={
              option === level
                ? 'level-button level-button--active'
                : 'level-button'
            }
            aria-label={`Level ${option}`}
            aria-pressed={option === level}
            disabled={levelLocked && option <= level}
            onClick={() => dispatch({ type: 'setStartingLevel', level: option })}
          >
            {option}
          </button>
        ))}
      </div>
      <div className="controls__row">
        <button
          type="button"
          className="control-button control-button--wide"
          onClick={() => dispatch({ type: 'togglePause' })}
          disabled={pauseDisabled}
        >
          {paused ? 'Resume' : 'Pause'}
        </button>
        <button
          type="button"
          className="control-button control-button--wide"
          onClick={() => dispatch({ type: 'restart' })}
        >
          Restart
        </button>
      </div>
    </div>
  )
}
