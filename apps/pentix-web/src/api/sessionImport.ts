/**
 * The one finished-session import: the body of a local game and one `POST` that
 * stores it on the server under the player of the bearer token.
 */
import type { PentixGame } from '#pentix/core'

import type { PlayerActionLog } from '../engine/gameReducer.ts'
import { postJsonRequest } from './request.ts'

/** One finished game as the import endpoint accepts it. */
export interface SessionImportBody {
  readonly openingLevel: number
  readonly pieceIds: readonly number[]
  readonly pieces: readonly string[]
  /** The stored game that this session replays, when it replays one. */
  readonly gameId?: string
  /** The demo engine that played this session, when a rail board sent it. */
  readonly engineId?: string
  /** The column of the seeded demo mino, when a rail board sent it. */
  readonly seedColumn?: number
}

/** The stored values of one imported session. */
export interface SessionImportAnswer {
  readonly sessionId: string
  readonly score: number
  readonly clearedLines: number
  readonly blocks: number
  /** True when the store holds the session of this import. */
  readonly stored: boolean
  /** The session that this replay replaced, when it replaced one. */
  readonly replacedSessionId?: string
}

/** The replay fields that a finished session may carry. */
export type SessionReplayFields = Pick<
  SessionImportBody,
  'gameId' | 'engineId' | 'seedColumn'
>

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
 * player comes from the token, so the body carries no name. A replay names its
 * stored game, and a rail replay also names its engine and its seed column.
 */
export function buildSessionImportBody(
  game: PentixGame,
  log: PlayerActionLog,
  replay: SessionReplayFields = {},
): SessionImportBody {
  return {
    openingLevel: log.openingLevel,
    pieceIds: [...game.pieceIds],
    pieces: log.pieces.map((piece) => piece.actions),
    ...(replay.gameId === undefined ? {} : { gameId: replay.gameId }),
    ...(replay.engineId === undefined ? {} : { engineId: replay.engineId }),
    ...(replay.seedColumn === undefined
      ? {}
      : { seedColumn: replay.seedColumn }),
  }
}

/**
 * Posts one finished game with one optional token and answers its stored values.
 * A stored session answers `201` and a replay that stores nothing answers `200`,
 * so both count as success.
 */
export async function importSession(
  fetchImpl: SessionImportFetch,
  endpoint: string,
  body: SessionImportBody,
  token?: string,
): Promise<SessionImportAnswer> {
  const response = await fetchImpl(endpoint, {
    ...postJsonRequest(body, token),
    keepalive: true,
  })

  if (response.status !== 201 && response.status !== 200) {
    throw new SessionImportFailure(response.status)
  }

  return (await response.json()) as SessionImportAnswer
}

