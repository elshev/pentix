/**
 * The one finished-session import: the body of a local game and one `POST` that
 * stores it on the server.
 */
import type { PentixGame } from '#pentix/core'

import type { PlayerActionLog } from '../engine/gameReducer.ts'

/** One finished game as the import endpoint accepts it. */
export interface SessionImportBody {
  readonly name: string
  readonly openingLevel: number
  readonly pieceIds: readonly number[]
  readonly pieces: readonly string[]
}

/** The stored values of one imported session. */
export interface SessionImportAnswer {
  readonly sessionId: string
  readonly score: number
  readonly clearedLines: number
  readonly blocks: number
}

/** One `fetch` call as the import needs it. A test passes a stub. */
export type SessionImportFetch = typeof fetch

/**
 * Builds the body of one finished game. The piece list holds one more id than
 * the piece logs, so the server needs no random piece after the last one.
 */
export function buildSessionImportBody(
  game: PentixGame,
  log: PlayerActionLog,
  name: string,
): SessionImportBody {
  return {
    name,
    openingLevel: log.openingLevel,
    pieceIds: [...game.pieceIds],
    pieces: log.pieces.map((piece) => piece.actions),
  }
}

/** Posts one finished game and answers its stored values. A non-201 rejects. */
export async function importSession(
  fetchImpl: SessionImportFetch,
  endpoint: string,
  body: SessionImportBody,
): Promise<SessionImportAnswer> {
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    keepalive: true,
  })

  if (response.status !== 201) {
    throw new Error(`Session import answered status ${response.status}.`)
  }

  return (await response.json()) as SessionImportAnswer
}
