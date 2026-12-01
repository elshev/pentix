/**
 * The one finished-session import: the body of a local game and one `POST` that
 * stores it on the server under the player of the bearer token.
 */
import type { PentixGame } from '#pentix/core'

import type { PlayerActionLog } from '../engine/gameReducer.ts'

/** One finished game as the import endpoint accepts it. */
export interface SessionImportBody {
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

/** One refused import, with the status that the caller reads. */
export class SessionImportFailure extends Error {
  readonly status: number

  constructor(status: number) {
    super(`Session import answered status ${status}.`)
    this.name = 'SessionImportFailure'
    this.status = status
  }
}

/**
 * Builds the body of one finished game. The piece list holds one more id than
 * the piece logs, so the server needs no random piece after the last one. The
 * player comes from the token, so the body carries no name.
 */
export function buildSessionImportBody(
  game: PentixGame,
  log: PlayerActionLog,
): SessionImportBody {
  return {
    openingLevel: log.openingLevel,
    pieceIds: [...game.pieceIds],
    pieces: log.pieces.map((piece) => piece.actions),
  }
}

/** Posts one finished game with one token and answers its stored values. */
export async function importSession(
  fetchImpl: SessionImportFetch,
  endpoint: string,
  body: SessionImportBody,
  token: string,
): Promise<SessionImportAnswer> {
  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    keepalive: true,
  })

  if (response.status !== 201) {
    throw new SessionImportFailure(response.status)
  }

  return (await response.json()) as SessionImportAnswer
}

