import {
  PIECE_CATALOG,
  type GameSessionStatistics,
} from '#pentix/core'
import { StorageError } from './errors.js'

/** The JSON form of one session statistics value, as `game_sessions` holds it. */
export function encodeSessionStatistics(
  statistics: GameSessionStatistics,
): string {
  return JSON.stringify(statistics)
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function invalid(sessionId: string): StorageError {
  return new StorageError(
    `Pentix storage contains an invalid session statistics value for game session ${sessionId}.`,
  )
}

/**
 * Reads one stored statistics value. A value outside the statistics shape
 * fails the load, and the message names the session that holds it.
 */
export function decodeSessionStatistics(
  value: string | null,
  sessionId: string,
): GameSessionStatistics {
  if (typeof value !== 'string' || value.length === 0) {
    throw invalid(sessionId)
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(value)
  } catch {
    throw invalid(sessionId)
  }

  if (!isRecord(parsed)) {
    throw invalid(sessionId)
  }

  const actions = parsed.actions
  const pieceCounts = parsed.pieceCounts
  if (
    !isCount(parsed.score) ||
    !isCount(parsed.level) ||
    !isCount(parsed.clearedLines) ||
    !isCount(parsed.blocks) ||
    !isRecord(actions) ||
    !isCount(actions.moves) ||
    !isCount(actions.rotates) ||
    !isCount(actions.drops) ||
    !isRecord(pieceCounts)
  ) {
    throw invalid(sessionId)
  }

  const counts: Record<string, number> = {}
  for (const piece of PIECE_CATALOG) {
    const count = pieceCounts[piece.key]
    if (!isCount(count)) {
      throw invalid(sessionId)
    }
    counts[piece.key] = count
  }

  return Object.freeze({
    score: parsed.score,
    level: parsed.level,
    clearedLines: parsed.clearedLines,
    blocks: parsed.blocks,
    actions: Object.freeze({
      moves: actions.moves,
      rotates: actions.rotates,
      drops: actions.drops,
    }),
    pieceCounts: Object.freeze(counts),
  })
}
