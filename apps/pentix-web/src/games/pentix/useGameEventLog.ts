/** Effects that write the record of each game and demo board state change. */
import { useEffect, useRef } from 'react'

import type { DemoBoardState, GameState } from '../../engine/gameReducer.ts'
import {
  describeDemoBoardEvent,
  describeGameEvent,
  type GameLogEvent,
} from '../../engine/logEvents.ts'
import { clientLogger } from '../../logging/clientLogger.ts'

/** Writes one described event to the page logger. */
function writeEvent(event: GameLogEvent): void {
  switch (event.level) {
    case 'debug':
      clientLogger.debug(event.message, event.context)
      break
    case 'warn':
      clientLogger.warn(event.message, event.context)
      break
    case 'error':
      clientLogger.error(event.message, undefined, event.context)
      break
    default:
      clientLogger.info(event.message, event.context)
      break
  }
}

/**
 * Writes the record of each game state change. The hook keeps the previous
 * state in a ref, so the reducer stays pure and a StrictMode double render
 * writes no second record.
 */
export function useGameEventLog(state: GameState): void {
  const previousRef = useRef(state)

  useEffect(() => {
    const event = describeGameEvent(previousRef.current, state)
    if (event !== undefined) {
      writeEvent(event)
    }
    previousRef.current = state
  }, [state])
}

/** Writes the record of each demo board state change. */
export function useDemoBoardEventLog(board: DemoBoardState): void {
  const previousRef = useRef(board)

  useEffect(() => {
    const event = describeDemoBoardEvent(previousRef.current, board)
    if (event !== undefined) {
      writeEvent(event)
    }
    previousRef.current = board
  }, [board])
}
