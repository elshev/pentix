/** One-shot timer hook: one action after a delay, while the caller is active. */
import { useEffect } from 'react'
import type { Dispatch } from 'react'

import type { GameAction } from '../../engine/gameReducer.ts'

/**
 * Waits out `delayMs` while `active` is true, then dispatches `action` once. A
 * call passes a stable action value, so a render does not restart the timer.
 */
export function useOneShotTimer(
  active: boolean,
  delayMs: number,
  action: GameAction,
  dispatch: Dispatch<GameAction>,
): void {
  useEffect(() => {
    if (!active) {
      return
    }

    const timer = window.setTimeout(() => {
      dispatch(action)
    }, delayMs)

    return () => window.clearTimeout(timer)
  }, [active, delayMs, action, dispatch])
}
