/**
 * The one record table of the browser game.
 *
 * Each function compares two states and returns the record of the change, or
 * `undefined` when the change is not worth a record. The rules stay pure, so a
 * test covers them without a DOM. The hook `useGameEventLog` writes the result
 * to the page logger.
 *
 * A phase change wins over a settings change, and a settings change wins over a
 * session level change, so one state change writes one record. A tick, a move,
 * and a rotation write nothing.
 */
import type { LogContext, LogLevel } from '#pentix/core'

import type {
  DemoBoardState,
  GamePhase,
  GameState,
} from './gameReducer.ts'

/** One record that the event table describes. */
export interface GameLogEvent {
  readonly level: LogLevel
  readonly message: string
  readonly context: LogContext
}

function phaseEvent(
  previous: GameState,
  next: GameState,
): GameLogEvent | undefined {
  const from: GamePhase = previous.phase
  const to: GamePhase = next.phase
  if (from === to) {
    return undefined
  }

  const { level, score, clearedLines, blocks } = next.session.statistics

  switch (to) {
    case 'playing':
      if (from === 'game-over') {
        return { level: 'info', message: 'Game restarted', context: { level } }
      }
      if (from === 'paused') {
        return {
          level: 'info',
          message: 'Game resumed',
          context: { level, score },
        }
      }
      return { level: 'info', message: 'Game started', context: { level } }
    case 'paused':
      return { level: 'info', message: 'Game paused', context: { level, score } }
    case 'game-over':
      return {
        level: 'info',
        message: 'Game over',
        context: {
          score,
          level,
          clearedLineCount: clearedLines,
          blockCount: blocks,
        },
      }
    case 'demo': {
      let message = 'Demo started'
      if (from === 'demo-over') {
        message = 'Demo restarted'
      }
      if (from === 'demo-paused') {
        message = 'Demo resumed'
      }
      return {
        level: 'info',
        message,
        context: { engineId: next.mainEngineId },
      }
    }
    case 'demo-paused':
      return {
        level: 'info',
        message: 'Demo paused',
        context: { engineId: next.mainEngineId },
      }
    case 'demo-over':
      return {
        level: 'info',
        message: 'Demo finished',
        context: {
          engineId: next.mainEngineId,
          demoBoardCount: next.demoBoards.length,
        },
      }
    default:
      return undefined
  }
}

function settingsEvent(
  previous: GameState,
  next: GameState,
): GameLogEvent | undefined {
  const before = previous.settings
  const after = next.settings

  if (before.rotateDirection !== after.rotateDirection) {
    return {
      level: 'info',
      message: 'Rotation direction changed',
      context: { rotateDirection: after.rotateDirection },
    }
  }

  if (before.showNextPiece !== after.showNextPiece) {
    return {
      level: 'info',
      message: 'Next piece display changed',
      context: { showNextPiece: after.showNextPiece },
    }
  }

  if (before.startingLevel !== after.startingLevel) {
    return {
      level: 'info',
      message: 'Starting level changed',
      context: { level: after.startingLevel },
    }
  }

  return undefined
}

function levelEvent(
  previous: GameState,
  next: GameState,
): GameLogEvent | undefined {
  const level = next.session.statistics.level
  if (previous.session.statistics.level === level) {
    return undefined
  }

  return { level: 'debug', message: 'Level changed', context: { level } }
}

/** Describes one state change of the game. */
export function describeGameEvent(
  previous: GameState,
  next: GameState,
): GameLogEvent | undefined {
  return phaseEvent(previous, next) ?? settingsEvent(previous, next) ?? levelEvent(previous, next)
}

/** Describes one change of a demo board. */
export function describeDemoBoardEvent(
  previous: DemoBoardState,
  next: DemoBoardState,
): GameLogEvent | undefined {
  if (previous.id !== next.id) {
    return undefined
  }

  if (
    previous.session.status !== 'active' ||
    next.session.status !== 'game-over'
  ) {
    return undefined
  }

  const { score, level, clearedLines } = next.session.statistics

  return {
    level: 'info',
    message: 'Demo board finished',
    context: {
      boardId: next.id,
      engineId: next.engineId,
      score,
      level,
      clearedLineCount: clearedLines,
    },
  }
}
