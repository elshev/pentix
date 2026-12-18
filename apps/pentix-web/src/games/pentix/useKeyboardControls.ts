/**
 * Global keydown listener that dispatches the mapped game action. A key that a
 * text field owns belongs to that field, so a name and a password keep every
 * character, and Enter submits the form instead of starting a game.
 *
 * An open modal view keeps every key, so Enter and Space reach the popup and
 * start nothing behind it.
 *
 * `enabled` is false while a pending replay start owns the board stage: the
 * mapped key is still swallowed, and it starts and moves nothing.
 */
import { useEffect } from 'react'
import type { Dispatch } from 'react'

import type { GameAction, GamePhase } from '../../engine/gameReducer.ts'
import { isTextEntryTarget, readGameKey } from '../../engine/keyMap.ts'
import { hasOpenModal } from '../../modal/modalStore.ts'

export function useKeyboardControls(
  phase: GamePhase,
  dispatch: Dispatch<GameAction>,
  enabled = true,
): void {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      const decision = readGameKey(event.key, phase, {
        textEntry:
          target instanceof HTMLElement &&
          isTextEntryTarget(target.tagName, target.isContentEditable),
        enabled,
        modalOpen: hasOpenModal(),
        repeat: event.repeat,
      })
      if (decision.swallow) {
        event.preventDefault()
      }
      if (decision.action !== undefined) {
        dispatch(decision.action)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [phase, dispatch, enabled])
}
