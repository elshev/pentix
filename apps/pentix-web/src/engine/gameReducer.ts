/** Game state reducer — phase, settings, the main session, and the demo boards. */
import {
  appendPieceCode,
  applySessionAction,
  capturePieceLock,
  createPentixGame,
  createPentixGameSession,
  DEFAULT_USER_SETTINGS,
  gameSessionEngine,
  getDemoEngine,
  MAX_GAME_LEVEL as MAX_LEVEL,
  mergePentixGame,
  MIN_GAME_LEVEL as MIN_LEVEL,
  normalizeDemoEngineIds,
  SESSION_ACTIONS,
  withSessionLevel,
  withSeededDemoMino,
  type AdvancePentixGameSessionResult,
  type CompactPieceHistoryEntry,
  type DemoAction,
  type DemoEngineId,
  type MoveDirection,
  type PentixGame,
  type PentixGameSession,
  type PieceActionLog,
  type PieceIdSelector,
  type RotateDirection,
  type SessionAction,
} from '#pentix/core'

import { appendDemoReplayStep, createDemoReplay, type DemoReplay } from './demoReplay.ts'
import { isActivePhase, isDemoPhase, isPlayerPhase } from './phases.ts'
import type { GamePhase } from './phases.ts'

export type { GamePhase }

/** The board id the player controls. */
export const MAIN_BOARD_ID = 'main'

/**
 * The engine the main board's attract demo starts with: the Pentix branch rule,
 * so a fresh page opens on it. A swap replaces it, and the state then keeps the
 * arriving engine across player sessions and demo restarts, so the player's
 * choice survives.
 */
export const MAIN_DEMO_ENGINE_ID: DemoEngineId = 'pentix'

/**
 * The name shown on the main board while a player game runs. Temporary
 * placeholder until real user selection is wired into the browser client.
 */
export const PLAYER_NAME = 'Player01'

/** The main demo history of a state that has recorded no lock yet. */
const EMPTY_PIECE_HISTORY: readonly CompactPieceHistoryEntry[] =
  Object.freeze([])

/** The level bounds of a session, re-exported so the views keep one import. */
export { MAX_LEVEL, MIN_LEVEL }

/**
 * Delay before the game-over overlay accepts input. Key presses still coming
 * from active play would otherwise start a new game or the demo in the same
 * moment the final board appears.
 */
export const GAME_OVER_COOLDOWN_MS = 700

/**
 * One step of the replay prepare countdown. It matches the game-over cooldown,
 * so a replay start and a restart feel alike.
 */
export const REPLAY_COUNTDOWN_STEP_MS = 700

/** The first value of the replay countdown, which runs down to `1`. */
export const REPLAY_COUNTDOWN_FROM = 3

export interface GameSettings {
  readonly rotateDirection: RotateDirection
  readonly showNextPiece: boolean
  readonly startingLevel: number
  readonly demoEngineIds: readonly DemoEngineId[]
}

export const DEFAULT_SETTINGS: GameSettings = Object.freeze({
  rotateDirection: DEFAULT_USER_SETTINGS.game.rotateDirection,
  showNextPiece: DEFAULT_USER_SETTINGS.game.showNextPiece,
  startingLevel: DEFAULT_USER_SETTINGS.game.startingLevel,
  demoEngineIds: DEFAULT_USER_SETTINGS.game.demoEngines,
})

/**
 * One small demo board: the engine that plans it and the session it plays. All
 * demo boards of a state share the main board's `PentixGame`.
 */
export interface DemoBoardState {
  readonly id: string
  readonly engineId: DemoEngineId
  readonly session: PentixGameSession
  /** The column of this board's seed mino, so a replay import reproduces it. */
  readonly seedColumn: number
  /** The codes this board applied, recorded during a player board set. */
  readonly log: PlayerActionLog
}

/** The stored game that one board set replays, with its opening level. */
export interface ReplayCycle {
  readonly gameId: string
  readonly level: number
}

/** Whether the current board set started as a player game or an attract demo. */
export type BoardSetOrigin = 'demo' | 'player'

export interface GameState {
  readonly phase: GamePhase
  /** False only while a fresh player game over ignores start/restart/demo input. */
  readonly gameOverReady: boolean
  readonly settings: GameSettings
  readonly gravityEpoch: number
  /** The piece list every board of this state draws from. */
  readonly game: PentixGame
  /** The engine planning the main board's attract demo. It travels with a swap. */
  readonly mainEngineId: DemoEngineId
  /** The main board's session. */
  readonly session: PentixGameSession
  /** The compact piece history of the main demo board. */
  readonly history: readonly CompactPieceHistoryEntry[]
  /** The applied-step record of the main attract demo, or `undefined` outside one. */
  readonly demoReplay?: DemoReplay
  /** The parallel demo boards shown beside the main board. */
  readonly demoBoards: readonly DemoBoardState[]
  /** The action log of the current player session, empty outside one. */
  readonly playerLog: PlayerActionLog
  /** Whether the board set belongs to a player game or an attract demo. */
  readonly boardSetOrigin: BoardSetOrigin
  /** The stored game that this board set replays, or `undefined` outside one. */
  readonly replay?: ReplayCycle
}

/**
 * The player's recorded play of one session: its opening level and one action
 * string per played piece. A finished game sends it to the server once.
 */
export interface PlayerActionLog {
  readonly openingLevel: number
  readonly pieces: readonly PieceActionLog[]
}

export type GameAction =
  | { type: 'start' }
  | { type: 'demo' }
  | { type: 'restart' }
  | { type: 'demoRestart' }
  | {
      type: 'replay'
      /** The stored game to play, with its whole piece sequence. */
      game: PentixGame
      /** The opening level of the stored session. */
      level: number
    }
  | { type: 'gameOverCooldownElapsed' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'togglePause' }
  | { type: 'move'; direction: MoveDirection }
  | { type: 'rotate' }
  | { type: 'toggleRotateDirection' }
  | { type: 'toggleNextPiece' }
  | { type: 'applySettings'; settings: GameSettings }
  | { type: 'setDemoEngines'; engineIds: readonly DemoEngineId[] }
  | { type: 'setStartingLevel'; level: number }
  | { type: 'increaseLevel' }
  | { type: 'decreaseLevel' }
  | { type: 'tick' }
  | { type: 'drop' }
  | { type: 'swapBoard'; boardId: string }
  | {
      type: 'demoTick'
      /** The board the gravity step belongs to: `MAIN_BOARD_ID` or a rail slot id. */
      boardId: string
    }
  | {
      type: 'demoAction'
      /** The board the steering step belongs to: `MAIN_BOARD_ID` or a rail slot id. */
      boardId: string
      /** The next code of the engine's log, or `null` when the log is exhausted. */
      action: DemoAction | null
      sessionId: string
      pieceIndex: number
    }

export interface GameDependencies {
  readonly createId: () => string
  readonly userId?: string
  readonly selectPieceId?: PieceIdSelector
}

const DEFAULT_USER_ID = 'local-player'

function clampLevel(level: number): number {
  const integer = Number.isFinite(level) ? Math.trunc(level) : MIN_LEVEL
  return Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, integer))
}

/** The session that a board starts with, at `level`. */
function applyStartingLevel(
  session: PentixGameSession,
  level: number,
): PentixGameSession {
  return session.statistics.level === level
    ? session
    : withSessionLevel(session, level)
}

/**
 * Retunes the demo boards to `level` while the main board runs its attract
 * demo, so the whole rail speeds up or slows down together with it.
 */
function applyLevelToDemoBoards(
  boards: readonly DemoBoardState[],
  level: number,
): readonly DemoBoardState[] {
  return boards.map((board) => {
    const session = applyStartingLevel(board.session, level)
    return session === board.session ? board : { ...board, session }
  })
}

/**
 * Applies a chosen level to the configured starting level and to the live
 * session. The demo takes the new level at once so its gravity speed changes
 * without waiting for the next session. A running player game may only be
 * raised, because lowering it would rewind the engine's own progression.
 */
function changeLevel(state: GameState, level: number): GameState {
  const startingLevel = clampLevel(level)
  const playerGame = isPlayerPhase(state.phase)
  if (playerGame && startingLevel <= state.session.statistics.level) {
    return state
  }
  const settings = { ...state.settings, startingLevel }
  if (state.phase === 'demo' || state.phase === 'demo-paused') {
    return {
      ...state,
      settings,
      session: applyStartingLevel(state.session, startingLevel),
      demoBoards: applyLevelToDemoBoards(state.demoBoards, startingLevel),
    }
  }
  if (state.phase === 'demo-over') {
    // The finished demo keeps the level it played at, but the demo boards are
    // still playing, so the whole rail follows the chosen level at once.
    return {
      ...state,
      settings,
      demoBoards: applyLevelToDemoBoards(state.demoBoards, startingLevel),
    }
  }
  if (playerGame) {
    return {
      ...state,
      settings,
      session: applyStartingLevel(state.session, startingLevel),
    }
  }
  return { ...state, settings }
}

/** The level the player sees: the session's while a game runs, else the configured one. */
function currentLevel(state: GameState): number {
  return isPlayerPhase(state.phase)
    ? state.session.statistics.level
    : state.settings.startingLevel
}

/** One game plus every session that plays it: the main board and the demo boards. */
interface BoardSet {
  readonly game: PentixGame
  readonly mainEngineId: DemoEngineId
  readonly session: PentixGameSession
  readonly demoBoards: readonly DemoBoardState[]
}

/**
 * The stable id of a demo board: its rail slot, not its engine, so a slot keeps
 * its id when a swap gives it another engine.
 */
function demoBoardId(index: number): string {
  return `demo-slot-${index + 1}`
}

function createSessionForGame(
  game: PentixGame,
  deps: GameDependencies,
  startingLevel: number,
): PentixGameSession {
  return applyStartingLevel(
    createPentixGameSession({
      id: deps.createId(),
      userId: deps.userId ?? DEFAULT_USER_ID,
      game,
    }),
    startingLevel,
  )
}

/**
 * The single cell a demo board starts with comes from the shared demo playback:
 * one settled mino on the row before last, seeded when the session starts.
 */
export { withSeededDemoMino } from '#pentix/core'

/**
 * Creates one `PentixGame` and the whole board set that plays it, so the main
 * session and every demo board draw from the same piece list. The main session
 * gets the demo's seeded mino only when it is a demo session. Every demo board
 * always does, and it keeps its own seed column and its own log.
 */
function createDemoBoards(
  game: PentixGame,
  deps: GameDependencies,
  startingLevel: number,
  engineIds: readonly DemoEngineId[],
): readonly DemoBoardState[] {
  return Object.freeze(
    engineIds.map((engineId, index) => {
      const seedColumn = seedColumnFor(game)
      const boardSession = withSeededDemoMino(
        createSessionForGame(game, deps, startingLevel),
        seedColumn,
      )

      return {
        id: demoBoardId(index),
        engineId,
        session: boardSession,
        seedColumn,
        log: emptyPlayerLog(boardSession.statistics.level),
      }
    }),
  )
}

function createBoardSet(
  deps: GameDependencies,
  startingLevel: number,
  mainEngineId: DemoEngineId,
  seedMainSession: boolean,
  engineIds: readonly DemoEngineId[],
  replayGame?: PentixGame,
): BoardSet {
  const game =
    replayGame ??
    createPentixGame({
      id: deps.createId(),
      selectPieceId: deps.selectPieceId,
    })
  const session = createSessionForGame(game, deps, startingLevel)

  return {
    game,
    mainEngineId,
    session: seedMainSession ? withSeededDemoMino(session) : session,
    demoBoards: createDemoBoards(game, deps, startingLevel, engineIds),
  }
}

/** True when two selections name the same engines in the same order. */
function sameDemoEngineIds(
  left: readonly DemoEngineId[],
  right: readonly DemoEngineId[],
): boolean {
  return (
    left.length === right.length &&
    left.every((id, index) => id === right[index])
  )
}

/**
 * Applies a settings document and refreshes the rail only when the selection
 * changed. The main session, its log, the phase, and the replay stay as they are.
 */
function applyGameSettings(
  state: GameState,
  deps: GameDependencies,
  settings: GameSettings,
): GameState {
  const demoEngineIds = normalizeDemoEngineIds({
    game: { demoEngines: settings.demoEngineIds },
  })
  const nextSettings = sameDemoEngineIds(
    settings.demoEngineIds,
    demoEngineIds,
  )
    ? settings
    : { ...settings, demoEngineIds }
  if (sameDemoEngineIds(state.settings.demoEngineIds, demoEngineIds)) {
    return { ...state, settings: nextSettings }
  }

  return {
    ...state,
    settings: nextSettings,
    demoBoards: createDemoBoards(
      state.game,
      deps,
      state.session.statistics.level,
      demoEngineIds,
    ),
  }
}

/** Returns one random seed column of `game`, so a board opens somewhere new. */
function seedColumnFor(game: PentixGame): number {
  return Math.floor(Math.random() * game.board.width)
}

/** True while the game-over screen is still armed against stray input. */
function isGameOverCoolingDown(state: GameState): boolean {
  return state.phase === 'game-over' && !state.gameOverReady
}

/** Moves a running game or demo into its pause phase. */
function pauseState(state: GameState): GameState {
  if (state.phase === 'playing') {
    return { ...state, phase: 'paused' }
  }
  if (state.phase === 'demo') {
    return { ...state, phase: 'demo-paused' }
  }
  return state
}

/** Returns a paused game or demo to its running phase. */
function resumeState(state: GameState): GameState {
  if (state.phase === 'paused') {
    return { ...state, phase: 'playing' }
  }
  if (state.phase === 'demo-paused') {
    return { ...state, phase: 'demo' }
  }
  return state
}

/** True while a demo board may trade places with the main board. */
export function canSwapDemoBoard(phase: GamePhase): boolean {
  return isDemoPhase(phase) && phase !== 'demo-paused'
}

/** An empty player log for a session that opens at `openingLevel`. */
function emptyPlayerLog(openingLevel: number): PlayerActionLog {
  return Object.freeze({ openingLevel, pieces: Object.freeze([]) })
}

/**
 * Records one accepted player operation. A demo phase records nothing, and an
 * operation the engine blocked leaves the log alone.
 */
function recordPlayerAction(
  state: GameState,
  before: PentixGameSession,
  after: PentixGameSession,
  code: SessionAction,
): PlayerActionLog {
  if (state.phase !== 'playing' || after === before) {
    return state.playerLog
  }

  return Object.freeze({
    openingLevel: state.playerLog.openingLevel,
    pieces: appendPieceCode(state.playerLog.pieces, before, code),
  })
}

/**
 * Starts a new session on the main board and a fresh session on every demo
 * board, all from one game: the whole board set starts in parallel. The main
 * board keeps the demo engine it currently plays, so a swapped-in engine survives
 * the player's next game, and only a demo session gets the seeded mino.
 *
 * A replay start supplies its stored game and level, so every board plays that
 * sequence. Every other start builds a new game and clears the replay value.
 */
function startSession(
  state: GameState,
  deps: GameDependencies,
  phase: 'demo' | 'playing',
  target?: ReplayStartTarget,
): GameState {
  const level = clampLevel(target?.level ?? state.settings.startingLevel)
  const { game, mainEngineId, session, demoBoards } = createBoardSet(
    deps,
    level,
    state.mainEngineId,
    phase === 'demo',
    state.settings.demoEngineIds,
    target?.game,
  )
  return {
    ...state,
    phase,
    gameOverReady: true,
    gravityEpoch: state.gravityEpoch + 1,
    game,
    mainEngineId,
    session,
    history: EMPTY_PIECE_HISTORY,
    demoReplay: phase === 'demo' ? createDemoReplay(session) : undefined,
    demoBoards,
    // A player session opens a new log. A demo keeps the last one, because it
    // records nothing and the finished game already sent its import.
    playerLog:
      phase === 'playing'
        ? emptyPlayerLog(session.statistics.level)
        : state.playerLog,
    boardSetOrigin: phase === 'playing' ? 'player' : 'demo',
    replay:
      target === undefined
        ? undefined
        : Object.freeze({
            gameId: target.game.id,
            level: session.statistics.level,
          }),
  }
}

function startGame(state: GameState, deps: GameDependencies): GameState {
  return startSession(state, deps, 'playing')
}

/** One stored game that a board set replays, with the level it opened on. */
interface ReplayStartTarget {
  readonly game: PentixGame
  readonly level: number
}

/** Starts the whole board set on one stored game, at that game's level. */
function startReplay(
  state: GameState,
  deps: GameDependencies,
  target: ReplayStartTarget,
): GameState {
  return startSession(state, deps, 'playing', target)
}

function startDemo(state: GameState, deps: GameDependencies): GameState {
  return startSession(state, deps, 'demo')
}

/**
 * True while the attract demo holds its finished board because the rest of the
 * board set is still playing. The whole cycle restarts once every board's
 * session has ended, so the panels cycle together instead of drifting apart.
 */
export function isDemoCycleOver(state: GameState): boolean {
  return (
    state.phase === 'demo-over' &&
    state.demoBoards.every((board) => board.session.status === 'game-over')
  )
}

function applyAdvance(
  state: GameState,
  result: AdvancePentixGameSessionResult,
  code: SessionAction | null = null,
): GameState {
  const game = mergePentixGame(state.game, result.game)
  // Only the main attract demo records a history. A player operation runs in
  // the `playing` phase and leaves the log alone.
  const entry =
    state.phase === 'demo'
      ? capturePieceLock(state.session, result.session)
      : undefined
  const history =
    entry === undefined
      ? state.history
      : Object.freeze([...state.history, entry])
  const demoReplay =
    state.phase === 'demo' &&
    state.demoReplay !== undefined &&
    code !== null
      ? appendDemoReplayStep(
          state.demoReplay,
          state.session,
          result.session,
          code,
        )
      : state.demoReplay
  // A demo session that ends keeps its final board for the same delay a player
  // game over uses. `demoRestart` starts the next demo once that delay elapses.
  if (result.session.status === 'game-over' && state.phase === 'demo') {
    return {
      ...state,
      phase: 'demo-over',
      game,
      session: result.session,
      history,
      demoReplay,
    }
  }
  const gameOver = result.session.status === 'game-over'
  return {
    ...state,
    phase: gameOver ? 'game-over' : state.phase,
    // Arm the cooldown the moment the final board appears, so input left over
    // from active play cannot clear it.
    gameOverReady: gameOver ? false : state.gameOverReady,
    game,
    session: result.session,
    history,
    demoReplay,
  }
}

/** The session and piece an auto-play step was planned for. */
interface DemoStepOrigin {
  readonly sessionId: string
  readonly pieceIndex: number
}

/**
 * True while a planned step still belongs to the session's current piece. The
 * placement is deliberately not compared: every replayed action changes it.
 */
function isCurrentDemoStep(
  session: PentixGameSession,
  step: DemoStepOrigin,
): boolean {
  return (
    session.id === step.sessionId &&
    session.nextPieceIndex === step.pieceIndex
  )
}

/** The demo board a step addresses, when its session can still advance. */
function activeDemoBoard(
  state: GameState,
  boardId: string,
): DemoBoardState | undefined {
  const board = state.demoBoards.find((entry) => entry.id === boardId)
  return board !== undefined && board.session.status === 'active'
    ? board
    : undefined
}

/**
 * Appends one applied code of a demo board to that board's own log. A board
 * records during a player board set, and a code that the board blocked leaves
 * the log alone.
 */
function recordBoardCode(
  log: PlayerActionLog,
  before: PentixGameSession,
  after: PentixGameSession,
  code: SessionAction | null,
): PlayerActionLog {
  if (code === null || after === before) {
    return log
  }

  return Object.freeze({
    openingLevel: log.openingLevel,
    pieces: appendPieceCode(log.pieces, before, code),
  })
}

/**
 * Commits a step that belongs to one demo board: the shared piece list is merged
 * and only that slot's session is replaced. The phase and every other board stay
 * as they are, so a finished rail board keeps its final board.
 */
function applyDemoBoardAdvance(
  state: GameState,
  boardId: string,
  result: AdvancePentixGameSessionResult,
  code: SessionAction | null,
): GameState {
  return {
    ...state,
    game: mergePentixGame(state.game, result.game),
    demoBoards: state.demoBoards.map((entry) =>
      entry.id === boardId
        ? {
            ...entry,
            session: result.session,
            log:
              state.boardSetOrigin === 'demo'
                ? entry.log
                : recordBoardCode(
                    entry.log,
                    entry.session,
                    result.session,
                    code,
                  ),
          }
        : entry,
    ),
  }
}

/**
 * Applies one auto-play steering step: one action from the engine's log (when
 * there is one), through the shared engine. The step deliberately applies no
 * gravity tick, so the piece is never moved and descended in the same instant.
 * A hard drop's last-tick move is just the log's next code and arrives in the
 * following step, which is what separates the side-step from the drop.
 */
function applyDemoActionStep(
  session: PentixGameSession,
  game: PentixGame,
  action: DemoAction | null,
  selectPieceId?: PieceIdSelector,
): AdvancePentixGameSessionResult {
  return action === null
    ? { game, session }
    : applySessionAction(session, game, action, selectPieceId)
}

/**
 * Applies one player operation: the advance, then the log entry of the code.
 * A phase without a player session leaves the log alone.
 */
function withPlayerAction(
  state: GameState,
  result: AdvancePentixGameSessionResult,
  code: SessionAction,
): GameState {
  return {
    ...applyAdvance(state, result),
    playerLog: recordPlayerAction(state, state.session, result.session, code),
  }
}

/**
 * The name shown on the main board: the display name of the engine that owns
 * the attract demo, otherwise the placeholder player name.
 */
export function mainBoardName(state: GameState): string {
  if (isDemoPhase(state.phase)) {
    return getDemoEngine(state.mainEngineId).name
  }
  return PLAYER_NAME
}

export function createInitialState(
  deps: GameDependencies,
  phase: GamePhase = 'demo',
  settings: GameSettings = DEFAULT_SETTINGS,
): GameState {
  const { game, mainEngineId, session, demoBoards } = createBoardSet(
    deps,
    settings.startingLevel,
    MAIN_DEMO_ENGINE_ID,
    isDemoPhase(phase),
    settings.demoEngineIds,
  )
  return {
    phase,
    gameOverReady: true,
    settings,
    gravityEpoch: 0,
    game,
    mainEngineId,
    session,
    history: EMPTY_PIECE_HISTORY,
    demoReplay: isDemoPhase(phase) ? createDemoReplay(session) : undefined,
    demoBoards,
    playerLog: emptyPlayerLog(session.statistics.level),
    boardSetOrigin: isDemoPhase(phase) ? 'demo' : 'player',
  }
}

export function createGameReducer(deps: GameDependencies) {
  return function gameReducer(state: GameState, action: GameAction): GameState {
    switch (action.type) {
      case 'start':
      case 'restart':
        if (isGameOverCoolingDown(state)) {
          return state
        }
        return startGame(state, deps)

      case 'replay':
        return startReplay(state, deps, {
          game: action.game,
          level: action.level,
        })

      case 'demo':
        if (isGameOverCoolingDown(state)) {
          return state
        }
        return startDemo(state, deps)

      case 'gameOverCooldownElapsed':
        if (state.phase !== 'game-over' || state.gameOverReady) {
          return state
        }
        return { ...state, gameOverReady: true }

      case 'demoRestart':
        // The finished demo waits until the whole board set has ended, then the
        // next cycle starts from one new game: the rail's dead boards come back
        // instead of staying frozen. A stale timer cannot start an extra cycle.
        return isDemoCycleOver(state) ? startDemo(state, deps) : state

      case 'demoTick': {
        if (action.boardId === MAIN_BOARD_ID) {
          // Gravity is not planned, so only the phase decides whether the main
          // board's demo may take it. A settling tick still ends the demo.
          if (state.phase !== 'demo') {
            return state
          }
          return applyAdvance(
            state,
            gameSessionEngine.tick(
              state.session,
              state.game,
              deps.selectPieceId,
            ),
            SESSION_ACTIONS.tick,
          )
        }

        const board = activeDemoBoard(state, action.boardId)
        if (board === undefined || state.phase === 'demo-paused') {
          return state
        }
        return applyDemoBoardAdvance(
          state,
          board.id,
          gameSessionEngine.tick(board.session, state.game, deps.selectPieceId),
          SESSION_ACTIONS.tick,
        )
      }

      case 'demoAction': {
        if (action.boardId === MAIN_BOARD_ID) {
          // Ignore a step planned for another session or piece generation, or
          // one that arrives while the attract demo is not running.
          if (
            state.phase !== 'demo' ||
            !isCurrentDemoStep(state.session, action)
          ) {
            return state
          }

          return applyAdvance(
            state,
            applyDemoActionStep(
              state.session,
              state.game,
              action.action,
              deps.selectPieceId,
            ),
            action.action,
          )
        }

        // A finished demo board keeps its final board and ignores further steps.
        // A stale step leaves the whole board set unchanged, and a paused demo
        // holds every rail board.
        const board = activeDemoBoard(state, action.boardId)
        if (
          board === undefined ||
          state.phase === 'demo-paused' ||
          !isCurrentDemoStep(board.session, action)
        ) {
          return state
        }

        return applyDemoBoardAdvance(
          state,
          board.id,
          applyDemoActionStep(
            board.session,
            state.game,
            action.action,
            deps.selectPieceId,
          ),
          action.action,
        )
      }

      case 'swapBoard': {
        // Only the attract demo can trade places with the rail: a player's own
        // session must stay on the main board, and a paused demo holds both
        // sessions under the frozen view.
        if (!canSwapDemoBoard(state.phase)) {
          return state
        }
        const board = state.demoBoards.find(
          (entry) => entry.id === action.boardId,
        )
        if (board === undefined) {
          return state
        }

        return {
          ...state,
          // The arriving session decides whether the demo can keep playing or
          // must wait out the post-game-over delay.
          phase: board.session.status === 'active' ? 'demo' : 'demo-over',
          mainEngineId: board.engineId,
          session: board.session,
          history: EMPTY_PIECE_HISTORY,
          demoReplay: createDemoReplay(board.session),
          demoBoards: state.demoBoards.map((entry) =>
            entry.id === board.id
              ? {
                  ...entry,
                  engineId: state.mainEngineId,
                  session: state.session,
                }
              : entry,
          ),
        }
      }

      case 'pause':
        return pauseState(state)

      case 'resume':
        return resumeState(state)

      case 'togglePause': {
        const paused = pauseState(state)
        return paused === state ? resumeState(state) : paused
      }

      case 'move': {
        if (!isActivePhase(state.phase)) {
          return state
        }
        const session = gameSessionEngine.move(state.session, action.direction)
        if (session === state.session) {
          return state
        }
        return {
          ...state,
          session,
          playerLog: recordPlayerAction(
            state,
            state.session,
            session,
            action.direction === 'left'
              ? SESSION_ACTIONS.left
              : SESSION_ACTIONS.right,
          ),
        }
      }

      case 'rotate': {
        if (!isActivePhase(state.phase)) {
          return state
        }
        const session = gameSessionEngine.rotate(
          state.session,
          state.settings.rotateDirection,
        )
        if (session === state.session) {
          return state
        }
        return {
          ...state,
          session,
          playerLog: recordPlayerAction(
            state,
            state.session,
            session,
            state.settings.rotateDirection === 'clockwise'
              ? SESSION_ACTIONS.clockwise
              : SESSION_ACTIONS.anticlockwise,
          ),
        }
      }

      case 'applySettings':
        return applyGameSettings(state, deps, action.settings)

      case 'setDemoEngines':
        return applyGameSettings(state, deps, {
          ...state.settings,
          demoEngineIds: action.engineIds,
        })

      case 'toggleRotateDirection':
        return {
          ...state,
          settings: {
            ...state.settings,
            rotateDirection:
              state.settings.rotateDirection === 'clockwise'
                ? 'counterclockwise'
                : 'clockwise',
          },
        }

      case 'toggleNextPiece':
        return {
          ...state,
          settings: {
            ...state.settings,
            showNextPiece: !state.settings.showNextPiece,
          },
        }

      case 'setStartingLevel': {
        // The engine owns the level during a player game, but the player may
        // still raise it (see `changeLevel`).
        if (isPlayerPhase(state.phase)) {
          return changeLevel(state, action.level)
        }
        // Leaving game over through the selector obeys the same cooldown as the
        // overlay buttons and the hotkeys.
        if (isGameOverCoolingDown(state)) {
          return state
        }
        const withLevel = changeLevel(state, action.level)
        // Picking a level on the game-over screen starts that game right away.
        if (state.phase === 'game-over') {
          return startGame(withLevel, deps)
        }
        return withLevel
      }

      case 'increaseLevel':
        return changeLevel(state, currentLevel(state) + 1)

      case 'decreaseLevel':
        return changeLevel(state, currentLevel(state) - 1)

      case 'tick': {
        if (!isActivePhase(state.phase)) {
          return state
        }
        const result = gameSessionEngine.tick(
          state.session,
          state.game,
          deps.selectPieceId,
        )
        return withPlayerAction(state, result, SESSION_ACTIONS.tick)
      }

      case 'drop': {
        if (!isActivePhase(state.phase)) {
          return state
        }
        const result = gameSessionEngine.drop(
          state.session,
          state.game,
          deps.selectPieceId,
        )
        return {
          ...withPlayerAction(state, result, SESSION_ACTIONS.hardDrop),
          // Restart the gravity clock so the dropped piece gets a full tick
          // before it locks, giving the player time to adjust it.
          gravityEpoch: state.gravityEpoch + 1,
        }
      }

      default:
        return state
    }
  }
}