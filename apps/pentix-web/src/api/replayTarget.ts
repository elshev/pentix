/**
 * The replay target read: the compact game of one stored row and its opening
 * level. The read carries the whole piece sequence in `game.pieceIds`, so the
 * client rebuilds one `PentixGame` and plays it, and it carries no action log.
 */
import {
  decodeBoardCells,
  decodePieceIds,
  MAX_GAME_LEVEL,
  MIN_GAME_LEVEL,
  type PentixGame,
} from '#pentix/core'

/** The part of a response that the read uses. */
export interface ReplayTargetResponse {
  readonly status: number
  json(): Promise<unknown>
}

/** One `fetch` call as the read needs it. A test passes a stub. */
export type ReplayTargetFetch = (endpoint: string) => Promise<ReplayTargetResponse>

/** One stored row reduced to the game of a replay and its opening level. */
export interface ReplayTarget {
  /** The server id of the stored game, which the import names. */
  readonly gameId: string
  /** The stored game, rebuilt from its compact values. */
  readonly game: PentixGame
  /** The opening level of the stored session, when it carries one. */
  readonly level?: number
}

/** The body of one replay target read. */
interface ReplayTargetBody {
  readonly sessionId: string
  readonly game: {
    readonly id: string
    readonly name: string
    readonly width: number
    readonly height: number
    readonly cells: string
    readonly availablePieceIds: string
    readonly pieceIds: string
  }
  readonly level?: number
}

/** The level range that the level selector supports. */
const MIN_REPLAY_LEVEL = MIN_GAME_LEVEL
const MAX_REPLAY_LEVEL = MAX_GAME_LEVEL

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Replay target holds no ${field}.`)
  }

  return value
}

function requireSize(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(`Replay target holds no ${field}.`)
  }

  return value
}

/**
 * Decodes one replay target body into its game and level. A value outside its
 * rule rejects the whole read, so a start never runs on a partial game.
 */
export function decodeReplayTarget(body: unknown): ReplayTarget {
  if (typeof body !== 'object' || body === null) {
    throw new Error('Replay target is not an object.')
  }

  const { game, level, sessionId } = body as Partial<ReplayTargetBody> & {
    readonly game?: unknown
  }
  requireText(sessionId, 'session id')
  if (typeof game !== 'object' || game === null) {
    throw new Error('Replay target holds no game.')
  }

  const compact = game as ReplayTargetBody['game']
  const gameId = requireText(compact.id, 'game id')
  const width = requireSize(compact.width, 'game width')
  const height = requireSize(compact.height, 'game height')
  if (
    level !== undefined &&
    (typeof level !== 'number' ||
      !Number.isInteger(level) ||
      level < MIN_REPLAY_LEVEL ||
      level > MAX_REPLAY_LEVEL)
  ) {
    throw new Error(`Replay target holds a level outside the range.`)
  }

  const decoded: PentixGame = Object.freeze({
    id: gameId,
    name: typeof compact.name === 'string' ? compact.name : '',
    board: decodeBoardCells(width, height, requireText(compact.cells, 'cells')),
    availablePieceIds: decodePieceIds(
      requireText(compact.availablePieceIds, 'available piece ids'),
    ),
    pieceIds: decodePieceIds(requireText(compact.pieceIds, 'piece ids')),
  })

  return Object.freeze({
    gameId,
    game: decoded,
    ...(level === undefined ? {} : { level }),
  })
}

/** Reads one replay target and answers its game. A bad status rejects. */
export async function fetchReplayTarget(
  fetchImpl: ReplayTargetFetch,
  endpoint: string,
): Promise<ReplayTarget> {
  const response = await fetchImpl(endpoint)
  if (response.status !== 200) {
    throw new Error(`Replay target read answered status ${response.status}.`)
  }

  return decodeReplayTarget(await response.json())
}
