/** Effects that write the record of each game and demo board state change. */
import { useEffect, useRef } from 'react'

import type { LogLevel } from '#pentix/core'

import type { DemoBoardState, GameState } from '../../engine/gameReducer.ts'
import {
  describeDemoBoardEvent,
  describeGameEvent,
  type GameLogEvent,
} from '../../engine/logEvents.ts'
import { clientErrorReporter, clientLogger } from '../../logging/clientLogger.ts'

/** The one call of each level, so a new level is one entry here. */
const WRITE_BY_LEVEL: Readonly<
  Record<LogLevel, (event: GameLogEvent) => void>
> = Object.freeze({
  debug: (event) => clientLogger.debug(event.message, event.context),
  info: (event) => clientLogger.info(event.message, event.context),
  warn: (event) => clientLogger.warn(event.message, event.context),
  error: (event) => clientLogger.error(event.message, undefined, event.context),
})

/** Writes one described event to the page logger. */
function writeEvent(event: GameLogEvent): void {
  WRITE_BY_LEVEL[event.level](event)
}

/**
 * Writes the record of each game state change. The hook keeps the previous
 * state in a ref, so the reducer stays pure and a StrictMode double render
 * writes no second record. A phase change also sets the phase tag of the page
 * error reporter, so a later event names the last known phase.
 */
export function useGameEventLog(state: GameState): void {
  const previousRef = useRef(state)

  useEffect(() => {
    const previous = previousRef.current
    const event = describeGameEvent(previous, state)
    if (event !== undefined) {
      writeEvent(event)
    }
    if (previous.phase !== state.phase) {
      clientErrorReporter.setPhase(state.phase)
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