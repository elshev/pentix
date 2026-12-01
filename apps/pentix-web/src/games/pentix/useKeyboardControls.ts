/**
 * Global keydown listener that dispatches the mapped game action. A key that a
 * text field owns belongs to that field, so a name and a password keep every
 * character, and Enter submits the form instead of starting a game.
 */
import { useEffect } from 'react'
import type { Dispatch } from 'react'

import type { GameAction, GamePhase } from '../../engine/gameReducer.ts'
import { isTextEntryTarget, mapKeyToAction } from '../../engine/keyMap.ts'

export function useKeyboardControls(
  phase: GamePhase,
  dispatch: Dispatch<GameAction>,
): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        isTextEntryTarget(target.tagName, target.isContentEditable)
      ) {
        return
      }

      const action = mapKeyToAction(event.key, phase)
      if (action === undefined) {
        return
      }
      event.preventDefault()
      dispatch(action)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [phase, dispatch])
}