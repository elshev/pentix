/** Demo replay record and view for the main attract demo. */
import {
  applySessionAction,
  mergePentixGame,
  type PentixGame,
  type PentixGameSession,
  type SessionAction,
} from '#pentix/core'

/**
 * The applied steps of the main attract demo. `baseline` is the main session
 * at step `0`, `actions` is the flat string of applied codes in order, and
 * `pieceStarts` lists the action offsets where each piece starts.
 */
export interface DemoReplay {
  readonly baseline: PentixGameSession
  readonly actions: string
  readonly pieceStarts: readonly number[]
}

/** The target cursor for each replay control, or `undefined` when disabled. */
export interface ReplayControlTargets {
  readonly backAction?: number
  readonly backPiece?: number
  readonly forwardAction?: number
  readonly forwardPiece?: number
}

/** A replay view that rebuilds a main session at any action count. */
export interface DemoReplayView {
  readonly totalSteps: number
  sessionAt(step: number): PentixGameSession
}

interface ReplayState {
  readonly session: PentixGameSession
  readonly game: PentixGame
}

const EMPTY_PIECE_STARTS: readonly number[] = Object.freeze([0])

/** Starts a replay record at `baseline`, with no applied action. */
export function createDemoReplay(baseline: PentixGameSession): DemoReplay {
  return Object.freeze({
    baseline,
    actions: '',
    pieceStarts: EMPTY_PIECE_STARTS,
  })
}

/**
 * Appends one applied main demo step. A `null` steering code adds nothing. A
 * step that spawns the next piece adds the new action count as a piece start.
 */
export function appendDemoReplayStep(
  replay: DemoReplay,
  sessionBefore: PentixGameSession,
  sessionAfter: PentixGameSession,
  code: SessionAction | null,
): DemoReplay {
  if (code === null) {
    return replay
  }

  const actions = replay.actions + code
  const spawned = sessionAfter.nextPieceIndex !== sessionBefore.nextPieceIndex
  return Object.freeze({
    baseline: replay.baseline,
    actions,
    pieceStarts: spawned
      ? Object.freeze([...replay.pieceStarts, actions.length])
      : replay.pieceStarts,
  })
}

function applyStep(state: ReplayState, code: string): ReplayState {
  const result = applySessionAction(state.session, state.game, code)
  return {
    session: result.session,
    game: mergePentixGame(state.game, result.game),
  }
}

function clampStep(step: number, totalSteps: number): number {
  if (!Number.isFinite(step)) {
    return 0
  }
  return Math.min(Math.max(Math.trunc(step), 0), totalSteps)
}

/**
 * Builds one view over a record. It replays the codes once from the baseline
 * and keeps a checkpoint at each piece start, so one `sessionAt` call applies
 * at most the actions of one piece.
 */
export function createDemoReplayView(
  replay: DemoReplay,
  game: PentixGame,
): DemoReplayView {
  const totalSteps = replay.actions.length
  const starts = new Set(replay.pieceStarts)
  const checkpoints = new Map<number, ReplayState>()
  let state: ReplayState = { session: replay.baseline, game }
  checkpoints.set(0, state)

  for (let step = 0; step < totalSteps; step += 1) {
    state = applyStep(state, replay.actions[step])
    const next = step + 1
    if (starts.has(next)) {
      checkpoints.set(next, state)
    }
  }

  return {
    totalSteps,
    sessionAt(step: number): PentixGameSession {
      const target = clampStep(step, totalSteps)
      let start = 0
      for (const candidate of replay.pieceStarts) {
        if (candidate <= target) {
          start = candidate
        }
      }
      const checkpoint = checkpoints.get(start)
      if (checkpoint === undefined) {
        throw new Error(`Demo replay piece start ${start} has no checkpoint.`)
      }
      let current = checkpoint
      for (let index = start; index < target; index += 1) {
        current = applyStep(current, replay.actions[index])
      }
      return current.session
    },
  }
}

/**
 * Answers the target cursor of each replay control at `step`. A missing target
 * means that control is disabled.
 */
export function replayControlTargets(
  step: number,
  replay: DemoReplay,
): ReplayControlTargets {
  const total = replay.actions.length
  const cursor = clampStep(step, total)
  const currentStart = replay.pieceStarts.reduce(
    (latest, start) => (start <= cursor ? start : latest),
    0,
  )
  const previousStart = replay.pieceStarts.reduce<number | undefined>(
    (latest, start) =>
      start < currentStart && (latest === undefined || start > latest)
        ? start
        : latest,
    undefined,
  )
  const nextStart = replay.pieceStarts.find((start) => start > cursor)

  const backPiece =
    cursor > currentStart ? currentStart : previousStart

  return {
    ...(cursor > 0 ? { backAction: cursor - 1 } : {}),
    ...(backPiece === undefined ? {} : { backPiece }),
    ...(cursor < total ? { forwardAction: cursor + 1 } : {}),
    ...(nextStart === undefined ? {} : { forwardPiece: nextStart }),
  }
}
