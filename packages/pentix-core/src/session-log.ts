/** Compact, replayable session action log plus the functions that replay it. */
import { getPieceDefinition } from './catalog.js'
import type { PentixGame } from './game.js'
import { withSeededDemoMino } from './demo-seed.js'
import {
  createPentixGameSession,
  type AdvancePentixGameSessionResult,
  type PentixGameSession,
} from './session.js'
import { gameSessionEngine } from './session-engine.js'

/**
 * The recorded session action alphabet. Each entry maps an operation to its
 * single-character code:
 *
 * - `T` – tick (a gravity step where the active piece may settle)
 * - `L` – move the active piece left
 * - `R` – move the active piece right
 * - `C` – rotate the active piece clockwise
 * - `A` – rotate the active piece anticlockwise (counterclockwise)
 * - `H` – hard drop the active piece to its lowest position
 *
 * Soft drop is intentionally not represented and must not appear in a log.
 */
export const SESSION_ACTIONS = Object.freeze({
  tick: 'T',
  left: 'L',
  right: 'R',
  clockwise: 'C',
  anticlockwise: 'A',
  hardDrop: 'H',
} as const)

/** A single recorded session action code. */
export type SessionAction =
  (typeof SESSION_ACTIONS)[keyof typeof SESSION_ACTIONS]

/** Every valid session action code, in no particular order. */
export const SESSION_ACTION_CODES: readonly SessionAction[] = Object.freeze(
  Object.values(SESSION_ACTIONS),
)

/**
 * One played piece plus the compact sequence of single-character actions
 * applied to it (for example `"RCTT"`), identified by its stable numeric
 * catalog ID.
 */
export interface PieceActionLog {
  readonly pieceId: number
  readonly actions: string
}

/**
 * The durable, replayable representation of a session: the ordered actions
 * taken per piece, rather than the full board state after every action. A demo
 * log also carries its opening level and seed column, so replay reproduces the
 * seeded mino and the starting level. A human log carries neither field.
 */
export interface SessionActionLog {
  readonly sessionId: string
  readonly userId: string
  readonly gameId: string
  /** The opening level. Absent means the factory's default level. */
  readonly level?: number
  /** The column of the demo seed mino. Absent means no seed mino. */
  readonly seedColumn?: number
  readonly pieces: readonly PieceActionLog[]
}

/** The opening fields a session log may carry, before its actions run. */
interface OpeningState {
  /** The opening level. Absent means the factory's default level. */
  readonly level?: number
  /** The column of the demo seed mino. Absent means no seed mino. */
  readonly seedColumn?: number
}

/** Applies the opening level and the demo seed before the actions run. */
function applyOpeningState(
  log: OpeningState,
  session: PentixGameSession,
): PentixGameSession {
  const leveled =
    log.level === undefined
      ? session
      : Object.freeze({
          ...session,
          statistics: Object.freeze({
            ...session.statistics,
            level: log.level,
          }),
        })

  return log.seedColumn === undefined
    ? leveled
    : withSeededDemoMino(leveled, log.seedColumn)
}

/**
 * Reconstructs a `PentixGameSession` by folding the recorded actions through
 * the deterministic engine. The supplied game must already contain the piece
 * sequence the session was played against so no random extension occurs.
 */
export function replayPentixGameSession(
  log: SessionActionLog,
  game: PentixGame,
): PentixGameSession {
  let session = applyOpeningState(
    log,
    createPentixGameSession({
      id: log.sessionId,
      userId: log.userId,
      game,
    }),
  )
  let currentGame = game

  for (const pieceLog of log.pieces) {
    for (const action of pieceLog.actions) {
      switch (action) {
        case 'L':
          session = gameSessionEngine.move(session, 'left')
          break
        case 'R':
          session = gameSessionEngine.move(session, 'right')
          break
        case 'C':
          session = gameSessionEngine.rotate(session, 'clockwise')
          break
        case 'A':
          session = gameSessionEngine.rotate(session, 'counterclockwise')
          break
        case 'T': {
          const result = gameSessionEngine.tick(session, currentGame)
          session = result.session
          currentGame = result.game
          break
        }
        case 'H': {
          const result = gameSessionEngine.drop(session, currentGame)
          session = result.session
          currentGame = result.game
          break
        }
        default:
          throw new Error(`Unknown session action: ${action}.`)
      }
    }
  }

  return session
}

/**
 * A demo session log in compact form: its opening `level` and `seedColumn`, and
 * one action string per played piece. The strings carry no `T` code and hold no
 * piece id. Each string belongs to the game piece id at the same index.
 */
export interface CompactSessionActionLog {
  readonly sessionId: string
  readonly userId: string
  readonly gameId: string
  /** The opening level. Absent means the factory's default level. */
  readonly level?: number
  /** The column of the demo seed mino. Absent means no seed mino. */
  readonly seedColumn?: number
  /** One action string per played piece. A `T` code never appears. */
  readonly pieces: readonly string[]
}

/** The codes a compact demo action string may hold: every code except `T`. */
const COMPACT_DEMO_ACTIONS: ReadonlySet<string> = new Set(
  SESSION_ACTION_CODES.filter((code) => code !== SESSION_ACTIONS.tick),
)

/**
 * Appends one applied code to a log under the piece that was active at the time.
 * Each played piece gets one entry, so a code for a later piece starts a new
 * entry even when the next piece carries the same id.
 */
export function appendPieceCode(
  pieces: readonly PieceActionLog[],
  session: PentixGameSession,
  code: SessionAction,
): readonly PieceActionLog[] {
  const pieceId = getPieceDefinition(session.activePiece.key).id
  const pieceIndex = session.nextPieceIndex - 1
  const next = pieces.map((piece) => ({
    pieceId: piece.pieceId,
    actions: piece.actions,
  }))
  const lastPiece = next[next.length - 1]

  if (lastPiece === undefined || next.length <= pieceIndex) {
    next.push({ pieceId, actions: code })
  } else {
    lastPiece.actions += code
  }

  return Object.freeze(
    next.map((piece) =>
      Object.freeze({ pieceId: piece.pieceId, actions: piece.actions }),
    ),
  )
}

/** Applies one recorded code through the shared engine. */
function applyRecordedAction(
  session: PentixGameSession,
  game: PentixGame,
  code: string,
): AdvancePentixGameSessionResult {
  switch (code) {
    case SESSION_ACTIONS.tick:
      return gameSessionEngine.tick(session, game)
    case SESSION_ACTIONS.left:
      return { game, session: gameSessionEngine.move(session, 'left') }
    case SESSION_ACTIONS.right:
      return { game, session: gameSessionEngine.move(session, 'right') }
    case SESSION_ACTIONS.clockwise:
      return { game, session: gameSessionEngine.rotate(session, 'clockwise') }
    case SESSION_ACTIONS.anticlockwise:
      return {
        game,
        session: gameSessionEngine.rotate(session, 'counterclockwise'),
      }
    case SESSION_ACTIONS.hardDrop:
      return gameSessionEngine.drop(session, game)
    default:
      throw new Error(`Unknown session action: ${code}.`)
  }
}

/**
 * Expands a compact demo log into the full tick log that live demo playback
 * records. The helper opens the session at `level`, seeds it from `seedColumn`,
 * and then applies the action strings in order. A code gains one tick, unless
 * the code settled the piece or an `H` has another code left for the post-drop
 * side-step. After a string ends, ticks run until the piece changes or the
 * session ends. The piece id of each entry comes from the active piece, never
 * from the compact list.
 */
export function expandCompactDemoSessionLog(
  compact: CompactSessionActionLog,
  game: PentixGame,
): SessionActionLog {
  let session = applyOpeningState(
    compact,
    createPentixGameSession({
      id: compact.sessionId,
      userId: compact.userId,
      game,
    }),
  )
  let currentGame = game
  let pieces: readonly PieceActionLog[] = Object.freeze([])

  /**
   * Appends one code under the active piece, applies it, and reports whether the
   * step spawned the next piece.
   */
  const step = (code: SessionAction): boolean => {
    const pieceIndex = session.nextPieceIndex
    pieces = appendPieceCode(pieces, session, code)
    const result = applyRecordedAction(session, currentGame, code)
    session = result.session
    currentGame = result.game
    return session.nextPieceIndex !== pieceIndex
  }

  for (const line of compact.pieces) {
    const codes = [...line]
    let spawned = false

    for (let index = 0; index < codes.length; index += 1) {
      const code = codes[index]
      if (!COMPACT_DEMO_ACTIONS.has(code)) {
        throw new Error(
          `PentixGameSession ${compact.sessionId} has an unknown compact demo action: ${code}.`,
        )
      }
      if (session.status !== 'active') {
        break
      }

      // A code that settles the piece starts the next piece at once, so it
      // takes no tick. Demo playback keeps the action slot for the post-drop
      // side-step, so a hard drop with another code also takes no tick.
      const spawnedByCode = step(code as SessionAction)
      if (session.status !== 'active') {
        break
      }

      spawned = spawnedByCode
      if (
        !spawnedByCode &&
        !(code === SESSION_ACTIONS.hardDrop && index + 1 < codes.length)
      ) {
        spawned = step(SESSION_ACTIONS.tick)
        if (session.status !== 'active') {
          break
        }
      }
    }

    // Settle the piece that the string left active, then stop at the next one.
    while (session.status === 'active' && !spawned) {
      spawned = step(SESSION_ACTIONS.tick)
    }

    if (session.status !== 'active') {
      break
    }
  }

  return Object.freeze({
    sessionId: compact.sessionId,
    userId: compact.userId,
    gameId: compact.gameId,
    ...(compact.level === undefined ? {} : { level: compact.level }),
    ...(compact.seedColumn === undefined
      ? {}
      : { seedColumn: compact.seedColumn }),
    pieces,
  })
}