import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import {
  DEFAULT_BOARD_SIZE,
  DEFAULT_DEMO_ENGINE_COUNT,
  DEFAULT_USER_SETTINGS,
  PIECE_CATALOG,
  USER_TYPES,
  createDemoEngineInput,
  createPentixGame,
  decodePieceIds,
  defaultDemoEngineIds,
  MAX_SELECTED_DEMO_ENGINE_COUNT,
  demoEngineRegistry,
  delphi5DemoEngine,
  encodeBoardCells,
  encodePieceIds,
  encodeTimestamp,
  extraLevelForBlockCount,
  formatUtcDateInZone,
  getDemoEngine,
  getPieceDefinition,
  getPieceDefinitionById,
  GAME_HIGH_SCORE_ROW_COUNT,
} from '#pentix/core'

import { buildRenderGrid, getActiveCells } from '../apps/pentix-web/src/engine/projection.ts'
import {
  DEFAULT_SETTINGS,
  GAME_OVER_COOLDOWN_MS,
  MAIN_BOARD_ID,
  MAX_LEVEL,
  MIN_LEVEL,
  REPLAY_COUNTDOWN_FROM,
  REPLAY_COUNTDOWN_STEP_MS,
  createGameReducer,
  createInitialState,
  isDemoCycleOver,
  mainBoardName,
} from '../apps/pentix-web/src/engine/gameReducer.ts'
import { levelReadout } from '../apps/pentix-web/src/engine/levelReadout.ts'
import {
  advanceDemoPlan,
  nextDemoAction,
  nextDemoSlot,
  resolveDemoPlan,
} from '../apps/pentix-web/src/engine/demo.ts'
import {
  appendDemoReplayStep,
  createDemoReplay,
  createDemoReplayView,
  replayControlTargets,
} from '../apps/pentix-web/src/engine/demoReplay.ts'
import {
  buildAiTaskText,
  buildCopyStateText,
  demoFinalPosition,
  demoPlanInput,
  selectedDemoPiece,
} from '../apps/pentix-web/src/engine/demoCopy.ts'
import { getTickInterval } from '../apps/pentix-web/src/engine/gameLoop.ts'
import {
  describeDemoBoardEvent,
  describeGameEvent,
} from '../apps/pentix-web/src/engine/logEvents.ts'
import { mapKeyToAction, isTextEntryTarget, readGameKey } from '../apps/pentix-web/src/engine/keyMap.ts'
import {
  PHASE_LABELS,
  isActivePhase,
  isDemoPhase,
  isPausePhase,
} from '../apps/pentix-web/src/engine/phases.ts'
import {
  DEFAULT_LOCAL_DATE_FORMAT,
  browserTimeZone,
  formatLocalDateTime,
} from '../apps/pentix-web/src/time/format.ts'
import { createBrowserLogger } from '../apps/pentix-web/src/logging/logger.ts'
import {
  clientLogEndpoint,
} from '../apps/pentix-web/src/logging/endpoint.ts'
import {
  authLoginEndpoint,
  authLogoutEndpoint,
  authRegisterEndpoint,
  authSessionEndpoint,
  configuredServerOrigin,
  gameHighScoreEndpoint,
  highScoreEndpoint,
  highScoreListType,
  replayTargetEndpoint,
  sessionImportEndpoint,
  userSettingsEndpoint,
} from '../apps/pentix-web/src/api/endpoint.ts'
import {
  decodeReplayTarget,
  fetchReplayTarget,
} from '../apps/pentix-web/src/api/replayTarget.ts'
import { replayStartState } from '../apps/pentix-web/src/games/pentix/replayStartState.ts'
import { DEFAULT_RIGHT_PANEL } from '../apps/pentix-web/src/games/pentix/rightPanel.ts'
import {
  availableEngines,
  toggleEngineSelection,
} from '../apps/pentix-web/src/games/pentix/engineChoice.ts'
import {
  demoRailColumnCount,
  demoRailRowCount,
} from '../apps/pentix-web/src/games/pentix/demoRailLayout.ts'
import {
  restartActionLabel,
  restartActionTitle,
} from '../apps/pentix-web/src/games/pentix/gameOverLabels.ts'
import {
  buildSessionImportBody,
  importSession,
  SessionImportFailure,
} from '../apps/pentix-web/src/api/sessionImport.ts'
import {
  AUTH_PROFILE_STORAGE_KEY,
  AUTH_TOKEN_STORAGE_KEY,
  browserTokenStorage,
  clearStoredAuthUser,
  clearStoredToken,
  readStoredAuthUser,
  readStoredToken,
  storeAuthUser,
  storeToken,
} from '../apps/pentix-web/src/auth/authStore.ts'
import {
  readCachedUserSettings,
  settingsCacheKey,
  writeCachedUserSettings,
} from '../apps/pentix-web/src/settings/settingsCache.ts'
import {
  readAuthSession,
  revokeAuthSession,
  submitCredentials,
} from '../apps/pentix-web/src/api/auth.ts'
import {
  cachedSettingsFallback,
  readUserSettings,
  writeUserSettings,
} from '../apps/pentix-web/src/api/userSettings.ts'
import { isUnavailableStatus } from '../apps/pentix-web/src/api/request.ts'
import {
  gameSettingsFromUserSettings,
  settingsSaveDecision,
  showAiScoresFromUserSettings,
  userSettingsFromGameSettings,
} from '../apps/pentix-web/src/engine/userSettings.ts'
import {
  AUTH_FIELD_METADATA,
  authFormProblem,
  PASSWORD_MISMATCH_MESSAGE,
  passwordAutoComplete,
} from '../apps/pentix-web/src/auth/authForm.ts'
import {
  decodeHighScoreList,
  fetchGameHighScores,
  fetchHighScores,
  latestHumanSessionId,
} from '../apps/pentix-web/src/api/highScores.ts'
import {
  canOpenGameScores,
  GAME_SCORE_READ_TYPE,
  PLAY_GLYPH,
  SCORE_ACTION_HEADERS,
  SCORE_OPEN_LABEL,
  scoreActionsDisabled,
  scoreRowClassName,
  scoreRowName,
  visibleGameScoreRows,
  withCurrentPlayerRow,
  showsCurrentPlayerRow,
} from '../apps/pentix-web/src/games/pentix/highScoreRows.ts'
import {
  beginLoading,
  loadingSnapshot,
} from '../apps/pentix-web/src/loading/loadingStore.ts'
import {
  closeModal,
  hasOpenModal,
  isTopModal,
  modalSnapshot,
  openModal,
} from '../apps/pentix-web/src/modal/modalStore.ts'
import {
  configuredSentryDsn,
  configuredSentryEnvironment,
  createMicroSentryReporter,
} from '../apps/pentix-web/src/logging/sentry.ts'

function createDeps(pieceIds = [0]) {
  let idCounter = 0
  let pieceCursor = 0
  return {
    createId: () => `id-${idCounter++}`,
    userId: '11111111-1111-7111-8111-111111111111',
    selectPieceId: () => pieceIds[pieceCursor++ % pieceIds.length],
  }
}

function settings(overrides = {}) {
  return { ...DEFAULT_SETTINGS, ...overrides }
}

/** One game state of `phase`, built from one dependency set. */
function gameState(phase = 'demo', pieceIds = [0]) {
  return createInitialState(createDeps(pieceIds), phase)
}

/** One reducer over one dependency set. */
function gameReducerFor(pieceIds = [0]) {
  return createGameReducer(createDeps(pieceIds))
}

/** One reducer run over one state: every action in turn. */
function play(reducer, state, ...actions) {
  return actions.reduce((current, action) => reducer(current, action), state)
}

/** One response shape that a read or a call receives. */
function jsonResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

/** A fetch stub that records every call and answers one response. */
function collectingFetch(answer) {
  const calls = []
  return {
    calls,
    fetch: async (endpoint, init) => {
      calls.push({ endpoint, init })
      return answer
    },
  }
}

const railEngineIds = defaultDemoEngineIds()

/** The rail board that currently plays `engineId`. */
function demoBoardByEngine(state, engineId) {
  const board = state.demoBoards.find((entry) => entry.engineId === engineId)
  assert.ok(board, `demo board for ${engineId}`)
  return board
}

/** A player game that just ended, still inside its post-game-over cooldown. */
function coolingGameOverState(deps) {
  const base = createInitialState(deps, 'game-over')
  return {
    ...base,
    session: { ...base.session, status: 'game-over' },
    gameOverReady: false,
  }
}

function withFixedRandom(value, fn) {
  const original = Math.random
  Math.random = () => value
  try {
    return fn()
  } finally {
    Math.random = original
  }
}

test('buildRenderGrid colors occupied cells and overlays the active piece', () => {
  const session = {
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 1 } },
    board: {
      width: 3,
      height: 2,
      rows: [
        [
          { row: 0, column: 0, isOccupied: true, pieceKey: '4Square' },
          { row: 0, column: 1, isOccupied: false },
          { row: 0, column: 2, isOccupied: false },
        ],
        [
          { row: 1, column: 0, isOccupied: false },
          { row: 1, column: 1, isOccupied: false },
          { row: 1, column: 2, isOccupied: false },
        ],
      ],
    },
  }

  const grid = buildRenderGrid(session)

  assert.deepEqual(grid[0][0], { pieceKey: '4Square', isActive: false })
  assert.deepEqual(grid[1][1], { pieceKey: '1Line', isActive: true })
  assert.deepEqual(grid[0][1], { pieceKey: undefined, isActive: false })
})

test('getActiveCells maps the origin plus rotated offsets', () => {
  const session = {
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 6 } },
    board: { ...DEFAULT_BOARD_SIZE, rows: [] },
  }

  assert.deepEqual(getActiveCells(session), [{ row: 1, column: 6 }])
})

test('default settings use anticlockwise rotation, hide next, start at level 9', () => {
  const state = gameState()

  assert.equal(state.phase, 'demo')
  assert.equal(state.settings.rotateDirection, 'counterclockwise')
  assert.equal(state.settings.showNextPiece, false)
  assert.equal(state.settings.startingLevel, 9)
  assert.equal(state.gravityEpoch, 0)
})

test('start begins a fresh session at the configured starting level', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const initial = createInitialState(deps, 'ready', settings({ startingLevel: 5 }))

  const started = reducer(initial, { type: 'start' })

  assert.equal(started.phase, 'playing')
  assert.equal(started.session.status, 'active')
  assert.equal(started.session.statistics.level, 5)
  assert.notEqual(started.session.id, initial.session.id)
})
test('a replay starts the board set on the stored game', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const initial = createInitialState(deps, 'demo', settings({ startingLevel: 9 }))
  const storedGame = createPentixGame({
    id: 'stored-game',
    selectPieceId: () => 6,
  })

  const replayed = reducer(initial, {
    type: 'replay',
    game: storedGame,
    level: 4,
  })

  assert.equal(replayed.phase, 'playing')
  assert.equal(replayed.game.id, 'stored-game')
  assert.deepEqual([...replayed.game.pieceIds], [...storedGame.pieceIds])
  assert.equal(
    getPieceDefinition(replayed.session.activePiece.key).id,
    6,
  )
  assert.equal(replayed.session.statistics.level, 4)
  assert.deepEqual(replayed.replay, { gameId: 'stored-game', level: 4 })
  assert.notEqual(replayed.gravityEpoch, initial.gravityEpoch)

  for (const board of replayed.demoBoards) {
    assert.equal(board.session.statistics.level, 4)
    assert.equal(getPieceDefinition(board.session.activePiece.key).id, 6)
    assert.ok(board.seedColumn >= 0)
    assert.ok(board.seedColumn < replayed.game.board.width)
    assert.deepEqual(board.log.pieces, [])
  }
})

test('a new game clears the replay value', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const storedGame = createPentixGame({
    id: 'stored-game',
    selectPieceId: () => 6,
  })
  const replayed = reducer(createInitialState(deps, 'demo'), {
    type: 'replay',
    game: storedGame,
    level: 4,
  })

  const restarted = reducer(replayed, { type: 'restart' })
  assert.equal(restarted.replay, undefined)
  assert.notEqual(restarted.game.id, 'stored-game')

  const demo = reducer(restarted, { type: 'demo' })
  assert.equal(demo.replay, undefined)
})

test('a replay outlasts the stored sequence and extends it', () => {
  const deps = createDeps([3])
  const reducer = createGameReducer(deps)
  const storedGame = createPentixGame({
    id: 'stored-game',
    selectPieceId: () => 6,
  })
  let state = reducer(createInitialState(deps, 'demo'), {
    type: 'replay',
    game: storedGame,
    level: 9,
  })

  for (
    let step = 0;
    step < 40 && state.game.pieceIds.length <= storedGame.pieceIds.length;
    step += 1
  ) {
    state = reducer(state, { type: 'drop' })
    state = reducer(state, { type: 'tick' })
  }

  assert.ok(state.game.pieceIds.length > storedGame.pieceIds.length)
  assert.deepEqual(
    [...state.game.pieceIds.slice(0, storedGame.pieceIds.length)],
    [...storedGame.pieceIds],
  )
})

test('a board set remembers whether the player or the demo started it', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')

  assert.equal(demo.boardSetOrigin, 'demo')
  assert.equal(reducer(demo, { type: 'start' }).boardSetOrigin, 'player')
  assert.equal(reducer(demo, { type: 'demo' }).boardSetOrigin, 'demo')
  // A game-over initial state belongs to a player, not to the attract demo.
  assert.equal(createInitialState(deps, 'game-over').boardSetOrigin, 'player')

  const replayed = reducer(demo, {
    type: 'replay',
    game: createPentixGame({ id: 'stored-game', selectPieceId: () => 6 }),
    level: 9,
  })
  assert.equal(replayed.boardSetOrigin, 'player')
})

test('a rail board records its codes during a player board set', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')

  // a fresh player game records the rail board's gravity and actions
  const playing = reducer(demo, { type: 'start' })
  const playerBoard = playing.demoBoards[0]
  const playerTick = reducer(playing, {
    type: 'demoTick',
    boardId: playerBoard.id,
  })
  const nextBoard = playerTick.demoBoards[0]
  assert.notEqual(nextBoard.session, playerBoard.session)
  assert.equal(nextBoard.log.pieces.length, 1)
  assert.equal(nextBoard.log.pieces[0].actions, 'T')
  assert.equal(nextBoard.log.openingLevel, playing.session.statistics.level)

  // a replay records its codes too
  const storedGame = createPentixGame({
    id: 'stored-game',
    selectPieceId: () => 6,
  })
  const replayed = reducer(demo, {
    type: 'replay',
    game: storedGame,
    level: 9,
  })
  const replayTick = reducer(replayed, {
    type: 'demoTick',
    boardId: replayed.demoBoards[0].id,
  })
  assert.equal(replayTick.demoBoards[0].log.pieces[0].actions, 'T')
  assert.equal(replayTick.demoBoards[0].log.openingLevel, 9)

  // an attract cycle records nothing
  const attractTick = reducer(demo, {
    type: 'demoTick',
    boardId: demo.demoBoards[0].id,
  })
  assert.deepEqual(attractTick.demoBoards[0].log.pieces, [])

  // a new board set opens a new log
  const restarted = reducer(playerTick, { type: 'restart' })
  assert.deepEqual(restarted.demoBoards[0].log.pieces, [])
})



test('rotate follows the configured direction and the toggle flips it', () => {
  const deps = createDeps([6])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  assert.equal(playing.settings.rotateDirection, 'counterclockwise')

  const rotatedCcw = reducer(playing, { type: 'rotate' })
  assert.equal(rotatedCcw.session.activePiece.angle, 90)

  const toggled = reducer(playing, { type: 'toggleRotateDirection' })
  assert.equal(toggled.settings.rotateDirection, 'clockwise')

  const rotatedCw = reducer(toggled, { type: 'rotate' })
  assert.equal(rotatedCw.session.activePiece.angle, 270)
})

test('toggleNextPiece flips the preview flag', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const ready = createInitialState(deps)

  assert.equal(ready.settings.showNextPiece, false)

  const on = reducer(ready, { type: 'toggleNextPiece' })
  assert.equal(on.settings.showNextPiece, true)

  const off = reducer(on, { type: 'toggleNextPiece' })
  assert.equal(off.settings.showNextPiece, false)
})

test('starting level can be set directly, clamped, and stepped up or down', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  let state = createInitialState(deps)

  state = reducer(state, { type: 'setStartingLevel', level: 7 })
  assert.equal(state.settings.startingLevel, 7)

  state = reducer(state, { type: 'setStartingLevel', level: 42 })
  assert.equal(state.settings.startingLevel, 9)

  state = reducer(state, { type: 'setStartingLevel', level: -3 })
  assert.equal(state.settings.startingLevel, 0)

  state = reducer(state, { type: 'increaseLevel' })
  assert.equal(state.settings.startingLevel, 1)

  state = reducer(state, { type: 'decreaseLevel' })
  assert.equal(state.settings.startingLevel, 0)

  const floored = reducer(state, { type: 'decreaseLevel' })
  assert.equal(floored.settings.startingLevel, 0)

  const capped = reducer(
    { ...state, settings: { ...state.settings, startingLevel: 9 } },
    { type: 'increaseLevel' },
  )
  assert.equal(capped.settings.startingLevel, 9)
})

test('level changes follow the live session in the demo and while a player game is raised', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)

  const demo = createInitialState(deps, 'demo', settings({ startingLevel: 3 }))
  assert.equal(demo.session.statistics.level, 3)

  const demoUp = reducer(demo, { type: 'increaseLevel' })
  assert.equal(demoUp.settings.startingLevel, 4)
  assert.equal(demoUp.session.statistics.level, 4)

  const demoDown = reducer(demoUp, { type: 'decreaseLevel' })
  assert.equal(demoDown.settings.startingLevel, 3)
  assert.equal(demoDown.session.statistics.level, 3)

  const playing = createInitialState(deps, 'playing', settings({ startingLevel: 5 }))
  const playingUp = reducer(playing, { type: 'increaseLevel' })
  assert.equal(playingUp.settings.startingLevel, 6)
  // A running game follows the raise; lowering it stays refused.
  assert.equal(playingUp.session.statistics.level, 6)
  assert.equal(reducer(playingUp, { type: 'decreaseLevel' }), playingUp)
})

test('the level readout writes an extra level as a fraction', () => {
  assert.equal(levelReadout(9, 0), 'Level 9')
  assert.equal(levelReadout(9, 1), 'Level 9.1')
  assert.equal(levelReadout(9, 2), 'Level 9.2')
  assert.equal(levelReadout(9, 3), 'Level 9.3')
  assert.equal(levelReadout(9, extraLevelForBlockCount(499)), 'Level 9')
  assert.equal(levelReadout(9, extraLevelForBlockCount(500)), 'Level 9.1')
})

test('a new session starts below the extra levels', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const initial = createInitialState(
    deps,
    'ready',
    settings({ startingLevel: 9 }),
  )

  const started = reducer(initial, { type: 'start' })
  const { blocks, level } = started.session.statistics

  assert.equal(level, 9)
  assert.equal(levelReadout(level, extraLevelForBlockCount(blocks)), 'Level 9')
})

test('the level buttons stop at nine at every extra level', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(
    deps,
    'playing',
    settings({ startingLevel: 9 }),
  )
  const state = {
    ...playing,
    session: {
      ...playing.session,
      statistics: { ...playing.session.statistics, blocks: 1500 },
    },
  }

  assert.equal(MAX_LEVEL - MIN_LEVEL + 1, 10)
  assert.equal(extraLevelForBlockCount(state.session.statistics.blocks), 3)

  const raised = play(
    reducer,
    state,
    { type: 'increaseLevel' },
    { type: 'setStartingLevel', level: 9 },
  )

  assert.equal(raised.settings.startingLevel, 9)
  assert.equal(raised.session.statistics.level, 9)
  assert.equal(extraLevelForBlockCount(raised.session.statistics.blocks), 3)
})

test('move shifts the active piece and is ignored when not playing', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')
  const startColumn = playing.session.activePiece.origin.column

  const moved = reducer(playing, { type: 'move', direction: 'right' })
  assert.equal(moved.session.activePiece.origin.column, startColumn + 1)

  const ignored = reducer({ ...playing, phase: 'paused' }, { type: 'move', direction: 'right' })
  assert.equal(ignored.phase, 'paused')
  assert.equal(ignored.session.activePiece.origin.column, startColumn)
})

test('tick advances the active piece one row while there is room', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')
  const startRow = playing.session.activePiece.origin.row

  const ticked = reducer(playing, { type: 'tick' })
  assert.equal(ticked.session.activePiece.origin.row, startRow + 1)
})

test('drop advances the piece and awards fall-distance score', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  const dropped = reducer(playing, { type: 'drop' })
  assert.ok(dropped.session.statistics.score > 0)
  assert.equal(dropped.phase, 'playing')
})

test('a game-over session moves the phase to game-over', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')
  const overState = {
    ...playing,
    session: { ...playing.session, status: 'game-over' },
  }

  const next = reducer(overState, { type: 'tick' })
  assert.equal(next.phase, 'game-over')
})

test('pause and resume toggle the playing phase', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  const paused = reducer(playing, { type: 'pause' })
  assert.equal(paused.phase, 'paused')

  const resumed = reducer(paused, { type: 'resume' })
  assert.equal(resumed.phase, 'playing')
})

test('pause and resume toggle the demo phase', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')

  const paused = reducer(demo, { type: 'pause' })
  assert.equal(paused.phase, 'demo-paused')

  const resumed = reducer(paused, { type: 'resume' })
  assert.equal(resumed.phase, 'demo')
  assert.equal(resumed.session, demo.session)

  assert.equal(reducer(paused, { type: 'togglePause' }).phase, 'demo')
  assert.equal(reducer(demo, { type: 'togglePause' }).phase, 'demo-paused')
})

test('a demo pause holds the main board and every rail board', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const paused = reducer(createInitialState(deps, 'demo'), { type: 'pause' })
  const board = paused.demoBoards[0]

  assert.equal(reducer(paused, demoTickAction()), paused)
  assert.equal(reducer(paused, demoActionStep(paused, 'L')), paused)
  assert.equal(reducer(paused, demoTickAction(board.id)), paused)
  assert.equal(reducer(paused, demoBoardActionStep(board, 'L')), paused)
})

test('a swap is ignored while the demo is paused', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const paused = reducer(createInitialState(deps, 'demo'), { type: 'pause' })

  assert.equal(
    reducer(paused, { type: 'swapBoard', boardId: paused.demoBoards[0].id }),
    paused,
  )
})

test('the level selector retunes a paused demo', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const paused = reducer(createInitialState(deps, 'demo'), { type: 'pause' })

  const chosen = reducer(paused, { type: 'setStartingLevel', level: 5 })

  assert.equal(chosen.phase, 'demo-paused')
  assert.equal(chosen.settings.startingLevel, 5)
  assert.equal(chosen.session.statistics.level, 5)
  for (const board of chosen.demoBoards) {
    assert.equal(board.session.statistics.level, 5)
  }
})

test('the demo-paused phase belongs to the demo without advancing', () => {
  assert.equal(isDemoPhase('demo-paused'), true)
  assert.equal(isDemoPhase('paused'), false)
  assert.equal(isActivePhase('demo-paused'), false)
  assert.equal(isActivePhase('playing'), true)
  assert.equal(isPausePhase('demo-paused'), true)
  assert.equal(isPausePhase('paused'), true)
  assert.equal(isPausePhase('playing'), false)
  assert.equal(PHASE_LABELS['demo-paused'], 'Demo paused')
})

test('higher levels tick faster on the Delphi schedule', () => {
  assert.equal(getTickInterval(0), 1000)
  assert.equal(getTickInterval(5), 500)
  assert.equal(getTickInterval(9), 100)
  assert.equal(getTickInterval(20), 100)
  assert.ok(getTickInterval(1) > getTickInterval(5))
})

test('numeric keys move and rotate while playing', () => {
  assert.deepEqual(mapKeyToAction('7', 'playing'), { type: 'move', direction: 'left' })
  assert.deepEqual(mapKeyToAction('9', 'playing'), { type: 'move', direction: 'right' })
  assert.deepEqual(mapKeyToAction('8', 'playing'), { type: 'rotate' })
  assert.deepEqual(mapKeyToAction('5', 'playing'), { type: 'rotate' })
})

test('digits set the starting level before a game starts', () => {
  assert.deepEqual(mapKeyToAction('3', 'demo'), { type: 'setStartingLevel', level: 3 })
  assert.deepEqual(mapKeyToAction('8', 'demo'), { type: 'setStartingLevel', level: 8 })
})

test('plus and minus keys step the starting level', () => {
  assert.deepEqual(mapKeyToAction('+', 'demo'), { type: 'increaseLevel' })
  assert.deepEqual(mapKeyToAction('=', 'demo'), { type: 'increaseLevel' })
  assert.deepEqual(mapKeyToAction('-', 'demo'), { type: 'decreaseLevel' })
  assert.deepEqual(mapKeyToAction('_', 'demo'), { type: 'decreaseLevel' })
})

test('arrows map to movement and rotate keys to rotation', () => {
  assert.deepEqual(mapKeyToAction('ArrowLeft', 'playing'), { type: 'move', direction: 'left' })
  assert.deepEqual(mapKeyToAction('ArrowRight', 'playing'), { type: 'move', direction: 'right' })
  assert.deepEqual(mapKeyToAction('ArrowUp', 'playing'), { type: 'rotate' })
  assert.equal(mapKeyToAction('ArrowDown', 'playing'), undefined)
  assert.deepEqual(mapKeyToAction('z', 'playing'), { type: 'rotate' })
})

test('drop and start restart the gravity clock via the epoch', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  const dropped = reducer(playing, { type: 'drop' })
  assert.equal(dropped.gravityEpoch, playing.gravityEpoch + 1)

  const started = reducer(playing, { type: 'start' })
  assert.equal(started.gravityEpoch, playing.gravityEpoch + 1)
})

test('move and tick do not restart the gravity clock', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  assert.equal(
    reducer(playing, { type: 'move', direction: 'left' }).gravityEpoch,
    playing.gravityEpoch,
  )
  assert.equal(reducer(playing, { type: 'tick' }).gravityEpoch, playing.gravityEpoch)
})

function emptyBoard(width, height) {
  return {
    width,
    height,
    rows: Array.from({ length: height }, (_, row) =>
      Array.from({ length: width }, (_, column) => ({
        row,
        column,
        isOccupied: false,
      })),
    ),
  }
}

function filledBoard(width, height) {
  return {
    width,
    height,
    rows: Array.from({ length: height }, (_, row) =>
      Array.from({ length: width }, (_, column) => ({
        row,
        column,
        isOccupied: true,
        pieceKey: '4Square',
      })),
    ),
  }
}

/** An empty board with the given `[row, column]` cells settled. */
function boardWith(width, height, filled = []) {
  const board = emptyBoard(width, height)
  for (const [row, column] of filled) {
    board.rows[row][column] = { row, column, isOccupied: true, pieceKey: '4Square' }
  }
  return board
}

/** A demo state whose session is overridden (board, piece placement, status). */
function demoStateWith(deps, overrides) {
  const state = createInitialState(deps, 'demo')
  return { ...state, session: { ...state.session, ...overrides } }
}

/** A `demoAction` steering step carrying one code from the engine's log. */
function demoActionStep(state, action, overrides = {}) {
  return {
    type: 'demoAction',
    boardId: MAIN_BOARD_ID,
    action,
    sessionId: state.session.id,
    pieceIndex: state.session.nextPieceIndex,
    ...overrides,
  }
}

/** A `demoTick` gravity step addressed to one board. */
function demoTickAction(boardId = MAIN_BOARD_ID) {
  return { type: 'demoTick', boardId }
}

/** Replays one action and the gravity tick that follows it, in the hook's order. */
function replayDemoStep(reducer, state, action, overrides = {}) {
  const steered = reducer(state, demoActionStep(state, action, overrides))
  return reducer(steered, demoTickAction())
}

test('the initial phase is the demo', () => {
  const state = gameState()
  assert.equal(state.phase, 'demo')
})

test('the demo action creates a fresh demo session', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  const demo = reducer(playing, { type: 'demo' })
  assert.equal(demo.phase, 'demo')
  assert.equal(demo.session.status, 'active')
  assert.notEqual(demo.session.id, playing.session.id)
})

test('a stale demo step does not steer a different piece', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')

  // Simulate a step planned for a previous piece generation; by the time it is
  // applied the demo has already spawned the next piece.
  const stale = reducer(
    demo,
    demoActionStep(demo, 'H', {
      pieceIndex: demo.session.nextPieceIndex - 1,
    }),
  )

  assert.equal(stale, demo)
})

test('a demo step for another session is ignored', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')

  const stale = reducer(
    demo,
    demoActionStep(demo, 'L', { sessionId: 'session-missing' }),
  )

  assert.equal(stale, demo)
})

test('a steering step moves the piece without stepping gravity', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const { row, column } = demo.session.activePiece.origin

  const steered = reducer(demo, demoActionStep(demo, 'L'))

  // The action lands on its own; the interval's tick is a separate step.
  assert.equal(steered.session.activePiece.origin.row, row)
  assert.equal(steered.session.activePiece.origin.column, column - 1)
  assert.equal(steered.session.statistics.actions.moves, 1)
})

test('a gravity step descends the piece without steering it', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const { row, column } = demo.session.activePiece.origin

  const ticked = reducer(demo, demoTickAction())

  assert.equal(ticked.session.activePiece.origin.row, row + 1)
  assert.equal(ticked.session.activePiece.origin.column, column)
  assert.equal(ticked.session.statistics.actions.moves, 0)
})

test('a resting piece takes one legal action and then locks', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  // A nearly full floor keeps the piece resting after it steps sideways, and
  // the empty column keeps the lock from clearing the row.
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(
      (column) => [21, column],
    )),
    activePiece: { key: '1Line', angle: 0, origin: { row: 20, column: 5 } },
  })

  const steered = reducer(demo, demoActionStep(demo, 'R'))

  // The move applies at the resting placement and the piece stays unlocked.
  assert.equal(steered.session.statistics.blocks, 0)
  assert.equal(steered.session.activePiece.origin.column, 6)

  const locked = reducer(steered, demoTickAction())

  // The tick that follows the action is the one that locks the piece.
  assert.equal(locked.session.statistics.blocks, 1)
  assert.equal(locked.session.activePiece.key, demo.session.nextPieceKey)
  assert.equal(locked.session.nextPieceIndex, demo.session.nextPieceIndex + 1)
  assert.equal(locked.session.board.rows[20][6].isOccupied, true)
})

test('a blocked action still ticks and locks the resting piece', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  // The piece rests on the floor (row 21 occupied below) and the cell to its
  // left is settled too, so the left move can never happen.
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [
      [21, 5],
      [20, 4],
    ]),
    activePiece: { key: '1Line', angle: 0, origin: { row: 20, column: 5 } },
  })

  const steered = reducer(demo, demoActionStep(demo, 'L'))

  // The action is a no-op and the piece is still where it was.
  assert.equal(steered.session.statistics.blocks, 0)
  assert.equal(steered.session.activePiece.origin.column, 5)

  const locked = reducer(steered, demoTickAction())

  // The tick that follows still settles the piece.
  assert.equal(locked.session.statistics.blocks, 1)
  assert.equal(locked.session.activePiece.key, demo.session.nextPieceKey)
  assert.equal(locked.session.nextPieceIndex, demo.session.nextPieceIndex + 1)
  assert.equal(locked.session.id, demo.session.id)
  assert.equal(locked.session.board.rows[20][5].isOccupied, true)
})

test('a null action applies ticks only and settles the resting piece', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = demoStateWith(deps, {
    board: boardWith(3, 4, [0, 1, 2].map((column) => [3, column])),
    activePiece: { key: '1Line', angle: 0, origin: { row: 2, column: 1 } },
  })

  const steered = reducer(demo, demoActionStep(demo, null))
  assert.equal(steered.session.statistics.blocks, 0)
  assert.equal(steered.session.activePiece.origin.row, 2)

  const settled = reducer(steered, demoTickAction())

  assert.equal(settled.session.statistics.blocks, 1)
  assert.equal(settled.session.activePiece.key, demo.session.nextPieceKey)
  assert.equal(settled.session.nextPieceIndex, demo.session.nextPieceIndex + 1)
  assert.equal(settled.session.id, demo.session.id)
})

test('a demo step side-steps after the drop and locks in the pocket', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  // A mino on the row before last leaves a pocket beneath it on the floor. The
  // piece drops in the neighbouring column, side-steps into the pocket on its
  // own step, and the tick a full interval after the drop locks it there.
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [[20, 7]]),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 8 } },
  })

  const dropped = reducer(demo, demoActionStep(demo, 'H'))

  // The drop lands on the floor and locks nothing: its side-step is still ahead.
  assert.equal(dropped.session.statistics.blocks, 0)
  assert.equal(dropped.session.activePiece.origin.row, 21)
  assert.equal(dropped.session.activePiece.origin.column, 8)

  const steered = reducer(dropped, demoActionStep(dropped, 'L'))

  // The side-step is its own step, so it never rides the drop's instant.
  assert.equal(steered.session.statistics.blocks, 0)
  assert.equal(steered.session.activePiece.origin.row, 21)
  assert.equal(steered.session.activePiece.origin.column, 7)

  const locked = reducer(steered, demoTickAction())

  assert.equal(locked.session.statistics.blocks, 1)
  assert.equal(locked.session.board.rows[21][7].isOccupied, true)
  assert.equal(locked.session.board.rows[21][8].isOccupied, false)
  assert.equal(locked.session.nextPieceIndex, demo.session.nextPieceIndex + 1)
})

test('a hard drop leaves the piece resting before the next one appears', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [[20, 7]]),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 8 } },
  })

  const dropped = reducer(demo, demoActionStep(demo, 'H'))

  // Right after the drop the piece rests on the floor and is still the same
  // piece: nothing has locked and no new piece has spawned.
  assert.equal(dropped.session.nextPieceIndex, demo.session.nextPieceIndex)
  assert.equal(dropped.session.activePiece.origin.row, 21)
  assert.equal(dropped.session.statistics.blocks, 0)

  // The step after the drop is an action, not the locking tick.
  const steered = reducer(dropped, demoActionStep(dropped, 'L'))
  assert.equal(steered.session.statistics.blocks, 0)

  // Only the tick that follows the side-step locks it and spawns the next piece.
  const locked = reducer(steered, demoTickAction())

  assert.equal(locked.session.statistics.blocks, 1)
  assert.equal(locked.session.nextPieceIndex, demo.session.nextPieceIndex + 1)

  // The spawned piece is not steered in the instant it appears: only its own
  // steering step moves it, and that step does not descend it.
  const spawned = locked.session.activePiece.origin
  const nextSteered = reducer(locked, demoActionStep(locked, 'R'))

  assert.equal(nextSteered.session.activePiece.origin.row, spawned.row)
  assert.equal(nextSteered.session.activePiece.origin.column, spawned.column + 1)
})

test('a main demo lock appends one entry to the history', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [
      [21, 5],
      [20, 4],
    ]),
    activePiece: { key: '1Line', angle: 0, origin: { row: 20, column: 5 } },
  })
  assert.equal(demo.history.length, 0)

  const locked = reducer(demo, demoTickAction())

  assert.equal(locked.session.statistics.blocks, 1)
  assert.equal(locked.history.length, 1)
  assert.deepEqual([...locked.history[0]], [0, 0, 20, 5])
})

test('a demo tick that only moves the piece adds no history entry', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, []),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 6 } },
  })

  const moved = reducer(demo, demoTickAction())

  assert.equal(moved.session.statistics.blocks, 0)
  assert.equal(moved.history.length, 0)
})

test('a main demo line clear records the row and its colours', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const filled = Array.from({ length: 12 }, (_, column) => column)
    .filter((column) => column !== 6)
    .map((column) => [21, column])
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, filled),
    activePiece: { key: '1Line', angle: 0, origin: { row: 21, column: 6 } },
  })

  const locked = reducer(demo, demoTickAction())

  assert.equal(locked.session.statistics.clearedLines, 1)
  assert.equal(locked.history.length, 1)
  const entry = locked.history[0]
  assert.deepEqual([...entry.slice(0, 4)], [0, 0, 21, 6])
  assert.equal(entry[4].length, 1)
  assert.equal(entry[4][0][0], 21)
  const bytes = [...Buffer.from(entry[4][0][1], 'base64')]
  assert.equal(bytes[6], 1)
  assert.equal(bytes[0], 6)
})

test('rail demo locks and player locks add no history', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [
      [21, 5],
      [20, 4],
    ]),
    activePiece: { key: '1Line', angle: 0, origin: { row: 20, column: 5 } },
  })
  const locked = reducer(demo, demoTickAction())
  assert.equal(locked.history.length, 1)

  const board = locked.demoBoards[0]
  let afterRail = locked
  for (let step = 0; step < 30; step += 1) {
    afterRail = reducer(afterRail, demoTickAction(board.id))
  }
  const lockedBoard = afterRail.demoBoards.find((entry) => entry.id === board.id)
  assert.ok(lockedBoard.session.statistics.blocks > 0)
  assert.equal(afterRail.history, locked.history)

  const playing = createInitialState(deps, 'playing')
  const resting = {
    ...playing,
    session: {
      ...playing.session,
      board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [
        [21, 5],
        [20, 4],
      ]),
      activePiece: { key: '1Line', angle: 0, origin: { row: 20, column: 5 } },
    },
  }
  const lockedPlayer = reducer(resting, { type: 'tick' })

  assert.equal(lockedPlayer.session.statistics.blocks, 1)
  assert.equal(lockedPlayer.history.length, 0)
})

test('a new session or a swap clears the main demo history', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [
      [21, 5],
      [20, 4],
    ]),
    activePiece: { key: '1Line', angle: 0, origin: { row: 20, column: 5 } },
  })
  const locked = reducer(demo, demoTickAction())
  assert.equal(locked.history.length, 1)

  assert.equal(reducer(locked, { type: 'start' }).history.length, 0)
  assert.equal(reducer(locked, { type: 'restart' }).history.length, 0)
  assert.equal(reducer(locked, { type: 'demo' }).history.length, 0)

  const replayGame = createPentixGame({
    id: 'replay-game',
    selectPieceId: () => 0,
  })
  assert.equal(
    reducer(locked, { type: 'replay', game: replayGame, level: 3 }).history
      .length,
    0,
  )

  const over = {
    ...locked,
    phase: 'demo-over',
    session: { ...locked.session, status: 'game-over' },
    demoBoards: locked.demoBoards.map((board) => ({
      ...board,
      session: { ...board.session, status: 'game-over' },
    })),
  }
  assert.equal(reducer(over, { type: 'demoRestart' }).history.length, 0)

  const swapped = reducer(locked, {
    type: 'swapBoard',
    boardId: locked.demoBoards[0].id,
  })
  assert.equal(swapped.history.length, 0)
})

test('a demo pause and a level change keep the main demo history', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [
      [21, 5],
      [20, 4],
    ]),
    activePiece: { key: '1Line', angle: 0, origin: { row: 20, column: 5 } },
  })
  const locked = reducer(demo, demoTickAction())

  const retunedLive = reducer(locked, { type: 'setStartingLevel', level: 5 })
  assert.equal(retunedLive.phase, 'demo')
  assert.equal(retunedLive.history, locked.history)

  const paused = reducer(locked, { type: 'pause' })
  assert.equal(paused.phase, 'demo-paused')
  assert.equal(paused.history, locked.history)

  const retuned = reducer(paused, { type: 'setStartingLevel', level: 5 })
  assert.equal(retuned.phase, 'demo-paused')
  assert.equal(retuned.history, locked.history)
})

test('a demo replay record appends codes and piece starts', () => {
  const deps = createDeps([0])
  const baseline = createInitialState(deps, 'demo').session
  const replay = createDemoReplay(baseline)

  assert.equal(replay.actions, '')
  assert.deepEqual([...replay.pieceStarts], [0])
  assert.equal(appendDemoReplayStep(replay, baseline, baseline, null), replay)

  const ticked = appendDemoReplayStep(replay, baseline, baseline, 'T')
  assert.equal(ticked.actions, 'T')
  assert.deepEqual([...ticked.pieceStarts], [0])

  const spawned = appendDemoReplayStep(
    ticked,
    baseline,
    { ...baseline, nextPieceIndex: baseline.nextPieceIndex + 1 },
    'T',
  )
  assert.equal(spawned.actions, 'TT')
  assert.deepEqual([...spawned.pieceStarts], [0, 2])
})

test('the main demo reducer records applied replay steps', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const resting = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [
      [21, 5],
      [20, 4],
    ]),
    activePiece: { key: '1Line', angle: 0, origin: { row: 20, column: 5 } },
  })
  assert.equal(resting.demoReplay.actions, '')

  const locked = reducer(resting, demoTickAction())
  assert.equal(locked.demoReplay.actions, 'T')
  assert.deepEqual([...locked.demoReplay.pieceStarts], [0, 1])

  const free = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, []),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 6 } },
  })
  const steered = reducer(free, demoActionStep(free, 'L'))
  assert.equal(steered.demoReplay.actions, 'L')
  const nulled = reducer(steered, demoActionStep(steered, null))
  assert.equal(nulled.demoReplay.actions, 'L')

  const blockedState = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [
      [1, 5],
    ]),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 6 } },
  })
  const blocked = reducer(blockedState, demoActionStep(blockedState, 'L'))
  assert.equal(blocked.demoReplay.actions, 'L')
})

test('rail and player steps leave the main demo replay alone', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = reducer(createInitialState(deps, 'demo'), demoTickAction())
  const replay = demo.demoReplay
  assert.equal(replay.actions, 'T')

  const board = demo.demoBoards[0]
  let afterRail = demo
  for (let step = 0; step < 3; step += 1) {
    afterRail = reducer(afterRail, demoTickAction(board.id))
  }
  assert.equal(afterRail.demoReplay, replay)

  const playing = createInitialState(deps, 'playing')
  assert.equal(playing.demoReplay, undefined)
  assert.equal(reducer(playing, { type: 'tick' }).demoReplay, undefined)
})

test('a new demo and a swap reset the replay baseline', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = reducer(createInitialState(deps, 'demo'), demoTickAction())
  assert.equal(demo.demoReplay.actions, 'T')

  const restarted = reducer(demo, { type: 'demo' })
  assert.equal(restarted.demoReplay.actions, '')
  assert.equal(restarted.demoReplay.baseline, restarted.session)

  const swapped = reducer(demo, {
    type: 'swapBoard',
    boardId: demo.demoBoards[0].id,
  })
  assert.equal(swapped.demoReplay.actions, '')
  assert.equal(swapped.demoReplay.baseline, swapped.session)
})

test('a demo pause and a level change keep the replay record', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = reducer(createInitialState(deps, 'demo'), demoTickAction())
  const replay = demo.demoReplay

  const paused = reducer(demo, { type: 'pause' })
  assert.equal(paused.demoReplay, replay)

  const retuned = reducer(paused, { type: 'setStartingLevel', level: 5 })
  assert.equal(retuned.demoReplay, replay)
})

test('a demo replay view rebuilds the live session at the end', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  let state = createInitialState(deps, 'demo')
  for (let step = 0; step < 25; step += 1) {
    state = reducer(state, demoTickAction())
  }
  state = reducer(state, demoActionStep(state, 'L'))
  const replay = state.demoReplay

  assert.ok(replay.actions.length > 0)
  assert.ok(replay.pieceStarts.length >= 2)
  const view = createDemoReplayView(replay, state.game)

  assert.equal(view.totalSteps, replay.actions.length)
  assert.deepEqual(view.sessionAt(view.totalSteps), state.session)
  assert.deepEqual(view.sessionAt(0), replay.baseline)
  assert.deepEqual(view.sessionAt(-5), replay.baseline)
  assert.deepEqual(view.sessionAt(999), state.session)
  assert.notDeepEqual(view.sessionAt(view.totalSteps - 1), state.session)
})

test('the replay controls follow the piece starts and bounds', () => {
  const replay = {
    baseline: gameState().session,
    actions: 'TTTTTTTTTTTT',
    pieceStarts: [0, 5, 9],
  }

  assert.deepEqual(replayControlTargets(0, replay), {
    forwardAction: 1,
    forwardPiece: 5,
  })
  assert.deepEqual(replayControlTargets(2, replay), {
    backAction: 1,
    backPiece: 0,
    forwardAction: 3,
    forwardPiece: 5,
  })
  assert.deepEqual(replayControlTargets(5, replay), {
    backAction: 4,
    backPiece: 0,
    forwardAction: 6,
    forwardPiece: 9,
  })
  assert.deepEqual(replayControlTargets(9, replay), {
    backAction: 8,
    backPiece: 5,
    forwardAction: 10,
  })
  assert.deepEqual(replayControlTargets(12, replay), {
    backAction: 11,
    backPiece: 9,
  })
})

test('the pause overlay wires the demo replay controls', () => {
  const overlaySource = readFileSync(
    new URL(
      '../apps/pentix-web/src/games/pentix/PauseOverlay.tsx',
      import.meta.url,
    ),
    'utf8',
  )
  const gameSource = readFileSync(
    new URL('../apps/pentix-web/src/games/pentix/Game.tsx', import.meta.url),
    'utf8',
  )

  assert.match(overlaySource, /useState\(view\?\.totalSteps \?\? 0\)/)
  assert.match(overlaySource, /createDemoReplayView/)
  assert.match(overlaySource, /view\.sessionAt\(cursor\)/)
  assert.match(overlaySource, /replayControlTargets/)
  assert.match(
    overlaySource,
    /const replayBoard =\s*isAdmin && phase === 'demo-paused'/,
  )
  assert.match(
    overlaySource,
    /useEffect\(\(\) => \{\s*setCursor\(totalSteps\)/,
  )
  assert.match(overlaySource, /name: 'Back one action'/)
  assert.match(overlaySource, /name: 'Back one piece'/)
  assert.match(overlaySource, /name: 'Forward one action'/)
  assert.match(overlaySource, /name: 'Forward one piece'/)
  assert.match(overlaySource, /disabled=\{target === undefined\}/)
  assert.match(overlaySource, /setCursor\(target\)/)
  assert.match(gameSource, /game=\{game\}/)
  assert.match(gameSource, /demoReplay=\{demoReplay\}/)
})

test('a demo level change keeps the rebuilt board equal to the live board', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  let state = createInitialState(deps, 'demo')
  for (let step = 0; step < 25; step += 1) {
    state = reducer(state, demoTickAction())
  }
  const retuned = reducer(state, { type: 'setStartingLevel', level: 5 })
  const view = createDemoReplayView(retuned.demoReplay, retuned.game)
  const rebuilt = view.sessionAt(view.totalSteps)

  assert.deepEqual(rebuilt.board, retuned.session.board)
  assert.deepEqual(rebuilt.activePiece, retuned.session.activePiece)
  assert.equal(rebuilt.statistics.level, state.session.statistics.level)
  assert.notEqual(
    rebuilt.statistics.level,
    retuned.session.statistics.level,
  )
})

/** A main demo replay with at least `lockCount` locked pieces and one active piece. */
function demoReplayWithLocks(lockCount = 3) {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  let state = createInitialState(deps, 'demo')
  // Each 1Line lock takes about 20 ticks at the demo cadence.
  const maxTickCount = 400
  let tickCount = 0
  while (
    state.demoReplay.pieceStarts.length <= lockCount &&
    tickCount < maxTickCount
  ) {
    state = reducer(state, demoTickAction())
    tickCount += 1
  }
  const replay = state.demoReplay
  return {
    replay,
    view: createDemoReplayView(replay, state.game),
  }
}

test('the selected demo piece follows the replay piece blocks', () => {
  const { replay } = demoReplayWithLocks(3)
  const [first, second, third] = replay.pieceStarts
  const lastStart = replay.pieceStarts[replay.pieceStarts.length - 1]

  assert.deepEqual(selectedDemoPiece(replay, first), {
    startOffset: first,
    nextStartOffset: second,
  })
  assert.deepEqual(selectedDemoPiece(replay, second - 1), {
    startOffset: first,
    nextStartOffset: second,
  })
  assert.deepEqual(selectedDemoPiece(replay, second), {
    startOffset: second,
    nextStartOffset: third,
  })
  assert.equal(
    selectedDemoPiece(replay, replay.actions.length).startOffset,
    lastStart,
  )
  assert.equal(
    selectedDemoPiece(replay, replay.actions.length).nextStartOffset,
    undefined,
  )
})

test('copy state holds the plan input at the selected piece start', () => {
  const { replay, view } = demoReplayWithLocks(3)
  const [, startOffset, nextStartOffset] = replay.pieceStarts
  const input = createDemoEngineInput(view.sessionAt(startOffset))

  assert.deepEqual(demoPlanInput(replay, view, startOffset + 1), input)
  const text = buildCopyStateText(replay, view, startOffset + 1)
  assert.deepEqual(JSON.parse(text), input)
  assert.equal(text, buildCopyStateText(replay, view, startOffset))
  assert.equal(
    text.split('\n').length < input.board.length + 10,
    true,
  )
  assert.deepEqual(
    demoPlanInput(replay, view, nextStartOffset),
    createDemoEngineInput(view.sessionAt(nextStartOffset)),
  )

  const activeStart = replay.pieceStarts[replay.pieceStarts.length - 1]
  assert.deepEqual(
    demoPlanInput(replay, view, view.totalSteps),
    createDemoEngineInput(view.sessionAt(activeStart)),
  )
})

test('an AI task holds the board, starting input, and final position', () => {
  const { replay, view } = demoReplayWithLocks(3)
  const [, startOffset, nextStartOffset] = replay.pieceStarts
  const finalPosition = demoFinalPosition(replay, view, startOffset + 1)
  const finalSession = view.sessionAt(nextStartOffset - 1)

  assert.ok(finalPosition !== undefined)
  assert.equal(
    finalPosition.pieceId,
    getPieceDefinition(finalSession.activePiece.key).id,
  )
  assert.equal(finalPosition.pieceKey, finalSession.activePiece.key)
  assert.equal(finalPosition.angleStep, finalSession.activePiece.angle / 90)
  assert.equal(finalPosition.row, finalSession.activePiece.origin.row)
  assert.equal(finalPosition.column, finalSession.activePiece.origin.column)
  assert.deepEqual(finalPosition.cells, getActiveCells(finalSession))

  const taskText = buildAiTaskText(replay, view, startOffset + 1)
  const blocks = [...taskText.matchAll(/```\n([\s\S]*?)```/g)].map(
    (match) => match[1],
  )
  const input = createDemoEngineInput(view.sessionAt(startOffset))
  assert.equal(blocks.length, 3)
  assert.deepEqual(JSON.parse(blocks[0]), input.board)
  assert.deepEqual(JSON.parse(blocks[1]), {
    piece: input.piece,
    position: input.position,
  })
  assert.deepEqual(JSON.parse(blocks[2]), finalPosition)
  assert.match(taskText, /docs\/pentix-demo-engine-rule\.md/)
  assert.match(taskText, /Don't look at the code in this step\./)
  assert.match(taskText, /investigate why and provide the fix/)
  assert.match(taskText, /algorithm can be improved/)

  const activeStart = replay.pieceStarts[replay.pieceStarts.length - 1]
  assert.equal(demoFinalPosition(replay, view, activeStart), undefined)
  assert.equal(demoFinalPosition(replay, view, view.totalSteps), undefined)
  assert.equal(buildAiTaskText(replay, view, activeStart), undefined)
})

test('the pause overlay wires the demo analysis copy buttons', () => {
  const overlaySource = readFileSync(
    new URL(
      '../apps/pentix-web/src/games/pentix/PauseOverlay.tsx',
      import.meta.url,
    ),
    'utf8',
  )

  assert.match(overlaySource, /buildCopyStateText/)
  assert.match(overlaySource, /buildAiTaskText/)
  assert.match(
    overlaySource,
    /const replayBoard =\s*isAdmin && phase === 'demo-paused'/,
  )
  assert.match(overlaySource, /className="pause-overlay__copy"/)
  assert.match(overlaySource, /aria-label="Demo analysis copy"/)
  assert.match(overlaySource, /aria-label="Copy state"/)
  assert.match(overlaySource, /aria-label="Copy AI task"/)
  assert.match(overlaySource, /The piece has not locked yet\./)
  assert.match(overlaySource, /disabled=\{aiTaskText === undefined\}/)
  assert.match(overlaySource, /copyStateText === undefined \? null/)
  assert.match(overlaySource, /navigator\.clipboard\?\.writeText\(text\)/)
  const copyRow = overlaySource.slice(
    overlaySource.indexOf('className="pause-overlay__copy"'),
  )
  assert.doesNotMatch(copyRow, /setCursor/)
})

test('a settling drop leaves the side-step to the next piece only', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  // The piece already rests on the floor, so the drop settles it immediately.
  const demo = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, []),
    activePiece: { key: '1Line', angle: 0, origin: { row: 21, column: 5 } },
  })

  const settled = reducer(demo, demoActionStep(demo, 'H'))

  assert.equal(settled.session.statistics.blocks, 1)
  assert.equal(settled.session.nextPieceIndex, demo.session.nextPieceIndex + 1)
  // The spawned piece keeps its spawn column.
  assert.equal(
    settled.session.activePiece.origin.column,
    Math.floor(settled.session.board.width / 2),
  )

  // A side-step still addressed to the settled piece is ignored, so it cannot
  // steer the piece that replaced it.
  const stale = reducer(
    settled,
    demoActionStep(settled, 'R', { pieceIndex: demo.session.nextPieceIndex }),
  )

  assert.equal(stale, settled)
  assert.equal(stale.session.board.rows[21][5].isOccupied, true)
  assert.equal(stale.session.board.rows[21][6].isOccupied, false)
})

test('a demo step that ends the demo game keeps the final board until every board ends', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const { row, column } = demo.session.activePiece.origin
  // Block the cell below the piece so it settles at the spawn point, and the
  // next spawn has nowhere to go: the demo game ends.
  const blocked = demoStateWith(deps, {
    board: boardWith(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height, [[row + 1, column]]),
    activePiece: demo.session.activePiece,
  })

  const over = reducer(blocked, demoActionStep(blocked, 'H'))

  assert.equal(over.phase, 'demo-over')
  assert.equal(over.session.status, 'game-over')
  assert.equal(over.session.id, blocked.session.id)

  // The rail is still playing, so the cycle keeps the finished board.
  assert.equal(reducer(over, { type: 'demoRestart' }), over)

  // Once every board has ended, the next cycle replaces the whole board set.
  const finished = {
    ...over,
    demoBoards: over.demoBoards.map((board) => ({
      ...board,
      session: { ...board.session, status: 'game-over' },
    })),
  }
  const restarted = reducer(finished, { type: 'demoRestart' })

  assert.equal(restarted.phase, 'demo')
  assert.equal(restarted.session.status, 'active')
  assert.notEqual(restarted.session.id, over.session.id)
  restarted.demoBoards.forEach((board, index) => {
    assert.equal(board.session.status, 'active')
    assert.notEqual(board.session.id, finished.demoBoards[index].session.id)
  })
})

test('starting from the demo enters a fresh player game', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps)

  const started = reducer(demo, { type: 'start' })
  assert.equal(started.phase, 'playing')
  assert.equal(started.session.status, 'active')
  assert.notEqual(started.session.id, demo.session.id)
})

test('space enters the demo after game over and starts a game from the demo', () => {
  assert.deepEqual(mapKeyToAction(' ', 'game-over'), { type: 'demo' })
  assert.deepEqual(mapKeyToAction(' ', 'demo'), { type: 'start' })
  assert.deepEqual(mapKeyToAction('Enter', 'game-over'), { type: 'start' })
  assert.deepEqual(mapKeyToAction('Enter', 'demo'), { type: 'start' })
  assert.deepEqual(mapKeyToAction(' ', 'playing'), { type: 'drop' })
  // A finished demo waits for the whole board set, so Space asks for the next
  // demo while Enter still takes the player to a game.
  assert.deepEqual(mapKeyToAction(' ', 'demo-over'), { type: 'demo' })
  assert.deepEqual(mapKeyToAction('Enter', 'demo-over'), { type: 'start' })
  assert.deepEqual(mapKeyToAction('4', 'demo-over'), {
    type: 'setStartingLevel',
    level: 4,
  })
})

test('Control toggles pause in the playable and demo phases', () => {
  for (const phase of ['playing', 'paused', 'demo', 'demo-paused']) {
    assert.deepEqual(mapKeyToAction('Control', phase), { type: 'togglePause' })
  }
  assert.equal(mapKeyToAction('Control', 'game-over'), undefined)
  assert.equal(mapKeyToAction('Control', 'demo-over'), undefined)
})

test('Space resumes a paused game and Enter starts from the paused demo', () => {
  assert.deepEqual(mapKeyToAction(' ', 'paused'), { type: 'resume' })
  assert.deepEqual(mapKeyToAction(' ', 'demo-paused'), { type: 'resume' })
  assert.deepEqual(mapKeyToAction('Spacebar', 'demo-paused'), {
    type: 'resume',
  })
  assert.deepEqual(mapKeyToAction(' ', 'playing'), { type: 'drop' })
  assert.deepEqual(mapKeyToAction(' ', 'demo'), { type: 'start' })
  assert.deepEqual(mapKeyToAction('Enter', 'demo-paused'), { type: 'start' })
})

test('a held Control key toggles nothing', () => {
  const context = { textEntry: false, enabled: true, modalOpen: false }

  assert.deepEqual(readGameKey('Control', 'playing', { ...context, repeat: true }), {
    swallow: true,
  })
  assert.deepEqual(readGameKey('Control', 'playing', context), {
    swallow: true,
    action: { type: 'togglePause' },
  })
  // A repeat of another key keeps its action.
  assert.deepEqual(
    readGameKey('ArrowLeft', 'playing', { ...context, repeat: true }),
    { swallow: true, action: { type: 'move', direction: 'left' } },
  )
})

test('a demo game over waits for the demo restart action', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps)
  const overState = {
    ...demo,
    session: { ...demo.session, status: 'game-over' },
  }

  const next = reducer(overState, { type: 'tick' })
  assert.equal(next.phase, 'demo-over')
  assert.equal(next.session.status, 'game-over')
  assert.equal(next.session.id, demo.session.id)
  // The attract loop is only restarted by the delay's own action, and only once
  // every board has ended.
  assert.equal(reducer(demo, { type: 'demoRestart' }), demo)
  assert.equal(reducer(next, { type: 'demoRestart' }), next)

  const finished = {
    ...next,
    demoBoards: next.demoBoards.map((board) => ({
      ...board,
      session: { ...board.session, status: 'game-over' },
    })),
  }
  const restarted = reducer(finished, { type: 'demoRestart' })
  assert.equal(restarted.phase, 'demo')
  assert.equal(restarted.session.status, 'active')
  assert.notEqual(restarted.session.id, demo.session.id)
  // No player-facing cooldown is armed for the attract loop.
  assert.equal(restarted.gameOverReady, true)
})

test('the demo cycle is over only once every board has ended', () => {
  const deps = createDeps([0, 1])
  const demo = createInitialState(deps, 'demo')
  const mainOver = {
    ...demo,
    phase: 'demo-over',
    session: { ...demo.session, status: 'game-over' },
  }

  // The rail is still playing, so the finished demo holds its board.
  assert.equal(isDemoCycleOver(demo), false)
  assert.equal(isDemoCycleOver(mainOver), false)

  const allOver = {
    ...mainOver,
    demoBoards: mainOver.demoBoards.map((board) => ({
      ...board,
      session: { ...board.session, status: 'game-over' },
    })),
  }
  assert.equal(isDemoCycleOver(allOver), true)

  // A player game never counts, even with every session finished.
  assert.equal(isDemoCycleOver({ ...allOver, phase: 'game-over' }), false)
})

test('the demo restart starts a fresh board set with the main engine kept', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const swapped = reducer(demo, { type: 'swapBoard', boardId: 'demo-slot-1' })
  const finished = {
    ...swapped,
    phase: 'demo-over',
    session: { ...swapped.session, status: 'game-over' },
    demoBoards: swapped.demoBoards.map((board) => ({
      ...board,
      session: { ...board.session, status: 'game-over' },
    })),
  }

  const restarted = reducer(finished, { type: 'demoRestart' })

  assert.equal(restarted.phase, 'demo')
  assert.equal(restarted.mainEngineId, railEngineIds[0])
  assert.notEqual(restarted.game.id, finished.game.id)
  // Every board is alive again, including the slot that had been dead.
  restarted.demoBoards.forEach((board, index) => {
    assert.equal(board.session.status, 'active')
    assert.equal(board.session.gameId, restarted.game.id)
    assert.notEqual(board.session.id, finished.demoBoards[index].session.id)
  })
  assert.deepEqual(
    restarted.demoBoards.map((board) => board.id),
    railEngineIds.map((_, index) => `demo-slot-${index + 1}`),
  )
  assert.deepEqual(
    restarted.demoBoards.map((board) => board.engineId),
    railEngineIds,
  )
  // Each new demo session starts with the seeded mino, not an empty board.
  restarted.demoBoards.forEach((board) => {
    assert.equal(filledCellCount(board.session.board), 1)
  })
})

test('the demo action starts a fresh board set from a finished demo', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')

  // The main demo is over while the rail still plays: a manual Space restart
  // replaces the whole set instead of waiting for the gate.
  const over = {
    ...demo,
    phase: 'demo-over',
    session: { ...demo.session, status: 'game-over' },
  }

  const restarted = reducer(over, { type: 'demo' })

  assert.equal(restarted.phase, 'demo')
  assert.equal(restarted.session.status, 'active')
  assert.notEqual(restarted.session.id, over.session.id)
  restarted.demoBoards.forEach((board, index) => {
    assert.equal(board.session.status, 'active')
    assert.notEqual(board.session.id, over.demoBoards[index].session.id)
  })
})

test('choosing a level on the game-over screen starts that level', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const over = {
    ...createInitialState(deps, 'game-over', settings({ startingLevel: 9 })),
    gameOverReady: true,
  }

  const started = reducer(over, { type: 'setStartingLevel', level: 3 })

  assert.equal(started.phase, 'playing')
  assert.equal(started.settings.startingLevel, 3)
  assert.equal(started.session.statistics.level, 3)
  assert.notEqual(started.session.id, over.session.id)
})

test('level buttons are inert during the cooldown but may raise a running game', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)

  const cooling = coolingGameOverState(deps)
  assert.equal(reducer(cooling, { type: 'setStartingLevel', level: 3 }), cooling)

  const playing = createInitialState(deps, 'playing', settings({ startingLevel: 2 }))
  // Lowering or keeping the level is refused while a player game runs.
  assert.equal(reducer(playing, { type: 'setStartingLevel', level: 2 }), playing)
  assert.equal(reducer(playing, { type: 'setStartingLevel', level: 0 }), playing)

  // Raising it applies to the live session and to the configured level.
  const raised = reducer(playing, { type: 'setStartingLevel', level: 6 })
  assert.equal(raised.phase, 'playing')
  assert.equal(raised.session.id, playing.session.id)
  assert.equal(raised.session.statistics.level, 6)
  assert.equal(raised.settings.startingLevel, 6)

  // The same rule holds while paused.
  const paused = reducer(playing, { type: 'pause' })
  const pausedRaised = reducer(paused, { type: 'setStartingLevel', level: 5 })
  assert.equal(pausedRaised.phase, 'paused')
  assert.equal(pausedRaised.session.statistics.level, 5)
})

test('the plus key raises a running game while minus cannot lower it', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing', settings({ startingLevel: 4 }))

  const up = reducer(playing, { type: 'increaseLevel' })
  assert.equal(up.session.statistics.level, 5)

  const down = reducer(up, { type: 'decreaseLevel' })
  assert.equal(down, up)
})

test('a level chosen during the demo delay applies to the next demo', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo', settings({ startingLevel: 2 }))
  const over = {
    ...demo,
    phase: 'demo-over',
    session: { ...demo.session, status: 'game-over' },
  }

  const chosen = reducer(over, { type: 'setStartingLevel', level: 7 })
  assert.equal(chosen.phase, 'demo-over')
  assert.equal(chosen.settings.startingLevel, 7)
  // The finished demo keeps the level it played at.
  assert.equal(chosen.session.statistics.level, 2)

  // The rail reaches its own end, so the next cycle may start.
  const finished = {
    ...chosen,
    demoBoards: chosen.demoBoards.map((board) => ({
      ...board,
      session: { ...board.session, status: 'game-over' },
    })),
  }
  const restarted = reducer(finished, { type: 'demoRestart' })
  assert.equal(restarted.phase, 'demo')
  assert.equal(restarted.session.statistics.level, 7)
})

test('a fresh game over ignores start, restart, and demo until the cooldown elapses', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const over = coolingGameOverState(deps)

  for (const action of [
    { type: 'start' },
    { type: 'restart' },
    { type: 'demo' },
  ]) {
    assert.equal(reducer(over, action), over)
  }

  // The final board the player is looking at survives the stray input.
  assert.equal(over.phase, 'game-over')
  assert.equal(over.session.status, 'game-over')
})

test('the elapsed cooldown re-enables the game-over actions', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const over = coolingGameOverState(deps)

  const ready = reducer(over, { type: 'gameOverCooldownElapsed' })
  assert.equal(ready.phase, 'game-over')
  assert.equal(ready.gameOverReady, true)
  assert.equal(ready.session, over.session)

  const restarted = reducer(ready, { type: 'restart' })
  assert.equal(restarted.phase, 'playing')
  assert.notEqual(restarted.session.id, over.session.id)

  const demo = reducer(ready, { type: 'demo' })
  assert.equal(demo.phase, 'demo')
  assert.notEqual(demo.session.id, over.session.id)

  // Outside game over the timer event is a no-op.
  const playing = createInitialState(deps, 'playing')
  assert.equal(reducer(playing, { type: 'gameOverCooldownElapsed' }), playing)
})

test('a tick that ends a player game enters game over with the cooldown armed', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')
  const lastMoment = {
    ...playing,
    session: { ...playing.session, status: 'game-over' },
  }

  const over = reducer(lastMoment, { type: 'tick' })
  assert.equal(over.phase, 'game-over')
  assert.equal(over.gameOverReady, false)
  assert.equal(over.session.status, 'game-over')
})

test('start and demo hotkeys are ignored until the game-over cooldown elapses', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const over = coolingGameOverState(deps)

  for (const key of [' ', 'Enter']) {
    const action = mapKeyToAction(key, over.phase)
    assert.notEqual(action, undefined)
    assert.equal(reducer(over, action), over)
  }
})

test('nextDemoAction replays the plan one code at a time', () => {
  const plan = {
    sessionId: 'session-1',
    pieceIndex: 1,
    actions: 'LRH',
    index: 0,
  }

  assert.equal(nextDemoAction(plan), 'L')

  const second = advanceDemoPlan(plan)
  assert.equal(nextDemoAction(second), 'R')

  const third = advanceDemoPlan(second)
  assert.equal(nextDemoAction(third), 'H')

  const exhausted = advanceDemoPlan(third)
  assert.equal(nextDemoAction(exhausted), null)
  // An exhausted plan stays exhausted and keeps ticking.
  assert.equal(advanceDemoPlan(exhausted), exhausted)
})

test('nextDemoAction ignores characters outside the demo alphabet', () => {
  const plan = {
    sessionId: 'session-1',
    pieceIndex: 1,
    actions: 'TX',
    index: 0,
  }

  assert.equal(nextDemoAction(plan), null)
  assert.equal(nextDemoAction(advanceDemoPlan(plan)), null)
})

test('a hard drop restarts the demo clock so the lock comes a full tick later', () => {
  // Every other action hands the clock back to the tick that closes the interval.
  assert.equal(nextDemoSlot('L'), 'tick')
  assert.equal(nextDemoSlot('R'), 'tick')
  assert.equal(nextDemoSlot('C'), 'tick')
  assert.equal(nextDemoSlot('A'), 'tick')
  assert.equal(nextDemoSlot(null), 'tick')

  // The drop's next slot is an action again: the log's last-tick move lands
  // halfway after the drop and the locking tick a full interval after it.
  assert.equal(nextDemoSlot('H'), 'action')
})

test('resolveDemoPlan asks the engine once per piece and keeps the log', () => {
  const session = {
    id: 'session-1',
    nextPieceIndex: 1,
    board: emptyBoard(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 0 } },
  }
  let planned = 0
  const engine = {
    id: 'test',
    name: 'Test',
    description: 'Plans a fixed log.',
    plan() {
      planned += 1
      return 'LLH'
    },
  }

  const first = resolveDemoPlan(null, session, engine)
  const second = resolveDemoPlan(first, session, engine)

  assert.equal(planned, 1)
  assert.equal(first.actions, 'LLH')
  assert.equal(first.index, 0)
  assert.equal(second, first)
})

test('resolveDemoPlan re-plans when a new piece spawns or the session changes', () => {
  const session = {
    id: 'session-1',
    nextPieceIndex: 1,
    board: emptyBoard(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 0 } },
  }
  let planned = 0
  const engine = {
    id: 'test',
    name: 'Test',
    description: 'Counts plans.',
    plan() {
      planned += 1
      return 'H'
    },
  }

  const first = resolveDemoPlan(null, session, engine)
  const nextPiece = resolveDemoPlan(
    first,
    { ...session, nextPieceIndex: 2 },
    engine,
  )
  assert.equal(planned, 2)
  assert.equal(nextPiece.pieceIndex, 2)
  assert.equal(nextPiece.index, 0)

  const nextSession = resolveDemoPlan(
    first,
    { ...session, id: 'session-2' },
    engine,
  )
  assert.equal(nextSession.sessionId, 'session-2')
  assert.equal(planned, 3)
})

/** A `demoAction` steering step for one demo board, carrying one code from its log. */
function demoBoardActionStep(board, action, overrides = {}) {
  return {
    type: 'demoAction',
    boardId: board.id,
    action,
    sessionId: board.session.id,
    pieceIndex: board.session.nextPieceIndex,
    ...overrides,
  }
}

/** Replays one action on a demo board and the tick that follows it. */
function replayDemoBoardStep(reducer, state, boardId, action, overrides = {}) {
  const board = state.demoBoards.find((entry) => entry.id === boardId)
  const steered = reducer(state, demoBoardActionStep(board, action, overrides))
  return reducer(steered, demoTickAction(boardId))
}

/** The catalog key of the piece at `index` in the shared game. */
function pieceKeyAt(game, index) {
  return getPieceDefinitionById(game.pieceIds[index]).key
}

function filledCellCount(board) {
  return board.rows.flat().filter((cell) => cell.isOccupied).length
}

test('a fresh state starts one demo board per selected engine', () => {
  const state = gameState('demo', [0, 1])
  const expectedEngines = railEngineIds

  assert.equal(expectedEngines.length, DEFAULT_DEMO_ENGINE_COUNT)
  assert.equal(state.demoBoards.length, DEFAULT_DEMO_ENGINE_COUNT)
  assert.deepEqual(
    state.demoBoards.map((board) => board.engineId),
    expectedEngines,
  )
  assert.deepEqual(
    state.demoBoards.map((board) => board.id),
    expectedEngines.map((_, index) => `demo-slot-${index + 1}`),
  )
  assert.equal(state.mainEngineId, 'pentix')

  const sessionIds = new Set([state.session.id])
  for (const board of state.demoBoards) {
    assert.equal(board.session.status, 'active')
    assert.equal(board.session.gameId, state.game.id)
    assert.equal(board.session.userId, state.session.userId)
    sessionIds.add(board.session.id)
  }
  assert.equal(sessionIds.size, state.demoBoards.length + 1)
})

test('a settings selection replaces the rail and keeps the main board', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const state = createInitialState(deps, 'playing')
  const selected = ['gemini-4-argon-high', 'kimi-k3-1-pro-max']

  const next = reducer(state, { type: 'setDemoEngines', engineIds: selected })

  assert.deepEqual(
    next.demoBoards.map((board) => board.engineId),
    selected,
  )
  assert.deepEqual(
    next.demoBoards.map((board) => board.id),
    ['demo-slot-1', 'demo-slot-2'],
  )
  assert.equal(next.session, state.session)
  assert.equal(next.playerLog, state.playerLog)
  assert.equal(next.game, state.game)
  assert.equal(next.replay, state.replay)
  assert.equal(next.phase, state.phase)
  assert.equal(next.boardSetOrigin, state.boardSetOrigin)
  assert.deepEqual(next.settings.demoEngineIds, selected)
  for (const board of next.demoBoards) {
    assert.equal(board.session.status, 'active')
    assert.equal(board.session.statistics.level, state.session.statistics.level)
    assert.deepEqual(board.log.pieces, [])
  }
})

test('an empty rail selection leaves no demo board', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const state = createInitialState(deps, 'playing')

  const next = reducer(state, { type: 'setDemoEngines', engineIds: [] })

  assert.deepEqual(next.demoBoards, [])
  assert.equal(next.session, state.session)
  assert.deepEqual(next.settings.demoEngineIds, [])
})

test('a removed rail engine leaves no finished board to import', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const state = createInitialState(deps, 'playing')
  const removedEngineId = state.demoBoards[0].engineId
  const finished = {
    ...state,
    demoBoards: state.demoBoards.map((board, index) =>
      index === 0
        ? { ...board, session: { ...board.session, status: 'game-over' } }
        : board,
    ),
  }

  const next = reducer(finished, {
    type: 'setDemoEngines',
    engineIds: ['kimi-k3-1-pro-max'],
  })

  assert.equal(
    next.demoBoards.some((board) => board.engineId === removedEngineId),
    false,
  )
  assert.deepEqual(
    next.demoBoards.map((board) => board.engineId),
    ['kimi-k3-1-pro-max'],
  )
})

test('a replay keeps the selected rail engines and the pentix main board', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const state = createInitialState(deps, 'demo')
  const selected = ['mimo-v2-6-pro-max', 'qwen-4-max-xhigh']
  const chosen = reducer(state, { type: 'setDemoEngines', engineIds: selected })
  const storedGame = createPentixGame({
    id: 'stored-game',
    selectPieceId: () => 3,
  })

  const replayed = reducer(chosen, {
    type: 'replay',
    game: storedGame,
    level: 4,
  })

  assert.equal(replayed.mainEngineId, 'pentix')
  assert.equal(replayed.phase, 'playing')
  assert.equal(replayed.replay.gameId, 'stored-game')
  assert.equal(replayed.boardSetOrigin, 'player')
  assert.deepEqual(
    replayed.demoBoards.map((board) => board.engineId),
    selected,
  )
  assert.deepEqual(
    replayed.demoBoards.map((board) => board.session.statistics.level),
    [4, 4],
  )

  const retuned = reducer(replayed, {
    type: 'setDemoEngines',
    engineIds: ['minimax-m4-xhigh'],
  })
  assert.equal(retuned.session, replayed.session)
  assert.equal(retuned.playerLog, replayed.playerLog)
  assert.equal(retuned.replay, replayed.replay)
  assert.equal(retuned.boardSetOrigin, replayed.boardSetOrigin)
  assert.equal(retuned.phase, replayed.phase)
  assert.deepEqual(
    retuned.demoBoards.map((board) => board.engineId),
    ['minimax-m4-xhigh'],
  )
})

test('every board draws from the one shared piece list', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')
  const first = demoBoardByEngine(playing, railEngineIds[0])
  const second = demoBoardByEngine(playing, railEngineIds[1])

  // Boards on the same index hold the same active and next pieces.
  assert.equal(playing.session.nextPieceIndex, first.session.nextPieceIndex)
  assert.equal(playing.session.activePiece.key, first.session.activePiece.key)
  assert.equal(playing.session.nextPieceKey, first.session.nextPieceKey)
  assert.equal(first.session.activePiece.key, second.session.activePiece.key)

  // A demo-board lock extends the one list; the main session keeps matching it.
  // A hard drop followed by its tick settles the piece.
  const stepped = replayDemoBoardStep(reducer, playing, first.id, 'H')
  const advanced = stepped.demoBoards.find((board) => board.id === first.id)

  assert.equal(stepped.game.id, playing.game.id)
  assert.ok(stepped.game.pieceIds.length > playing.game.pieceIds.length)
  assert.equal(advanced.session.statistics.blocks, 1)
  assert.equal(
    stepped.session.activePiece.key,
    pieceKeyAt(stepped.game, stepped.session.nextPieceIndex - 1),
  )
  assert.equal(
    advanced.session.activePiece.key,
    pieceKeyAt(stepped.game, advanced.session.nextPieceIndex - 1),
  )
})

test('a main-board advance extends the shared list for the demo boards', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  const dropped = reducer(playing, { type: 'drop' })
  const settled = reducer(dropped, { type: 'drop' })

  assert.equal(settled.game.id, playing.game.id)
  assert.ok(settled.game.pieceIds.length > playing.game.pieceIds.length)
  for (const board of settled.demoBoards) {
    assert.equal(board.session.gameId, settled.game.id)
    assert.equal(
      board.session.activePiece.key,
      pieceKeyAt(settled.game, board.session.nextPieceIndex - 1),
    )
  }
})

test('starting a game starts fresh demo-board sessions in parallel', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')

  const started = reducer(demo, { type: 'start' })

  assert.equal(started.phase, 'playing')
  assert.notEqual(started.game.id, demo.game.id)
  started.demoBoards.forEach((board, index) => {
    assert.notEqual(board.session.id, demo.demoBoards[index].session.id)
    assert.equal(board.session.status, 'active')
    assert.equal(board.session.gameId, started.game.id)
    assert.equal(board.session.statistics.level, started.session.statistics.level)
  })
})

test('restarting replaces the demo-board sessions', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')
  const advanced = replayDemoBoardStep(
    reducer,
    playing,
    playing.demoBoards[0].id,
    'H',
  )

  assert.equal(advanced.demoBoards[0].session.statistics.blocks, 1)
  assert.ok(filledCellCount(advanced.demoBoards[0].session.board) > 0)

  const restarted = reducer(advanced, { type: 'restart' })

  restarted.demoBoards.forEach((board, index) => {
    assert.notEqual(board.session.id, advanced.demoBoards[index].session.id)
    assert.equal(board.session.statistics.blocks, 0)
    assert.equal(board.session.statistics.score, 0)
    // A fresh demo board carries only its seeded mino.
    assert.equal(filledCellCount(board.session.board), 1)
  })
})

test('a demo session starts with one mino on the row before last', () => {
  const deps = createDeps([0, 1])
  const seeded = withFixedRandom(0.5, () => createInitialState(deps, 'demo'))
  const { width, height } = seeded.session.board
  const seedColumn = Math.floor(0.5 * width)

  const seedCells = seeded.session.board.rows
    .flat()
    .filter((cell) => cell.isOccupied)
  assert.equal(seedCells.length, 1)
  assert.equal(seedCells[0].row, height - 2)
  assert.equal(seedCells[0].column, seedColumn)
  // The seed is a settled mino, not a locked piece: it scores nothing.
  assert.equal(seeded.session.statistics.blocks, 0)
  assert.equal(seeded.session.statistics.score, 0)

  // Every rail demo board starts with its own seeded mino too.
  seeded.demoBoards.forEach((board) => {
    const occupied = board.session.board.rows
      .flat()
      .filter((cell) => cell.isOccupied)
    assert.equal(occupied.length, 1)
    assert.equal(occupied[0].row, height - 2)
  })
})

test('a player session starts on an empty main board', () => {
  const deps = createDeps([0, 1])
  const playing = withFixedRandom(0.5, () => createInitialState(deps, 'playing'))

  assert.equal(filledCellCount(playing.session.board), 0)
  // The rail keeps auto-playing, so its demo boards are still seeded.
  playing.demoBoards.forEach((board) => {
    assert.equal(filledCellCount(board.session.board), 1)
  })
})

test('the seeded mino stays on the demo board while it plays', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = withFixedRandom(0.5, () => createInitialState(deps, 'demo'))
  const { width, height } = demo.session.board
  const seedColumn = Math.floor(0.5 * width)

  let state = demo
  for (let step = 0; step < 6; step += 1) {
    state = replayDemoStep(reducer, state, 'H')
  }

  // Pieces have locked and the seeded mino is still on the board.
  assert.ok(state.session.statistics.blocks > 0)
  assert.equal(state.session.board.rows[height - 2][seedColumn].isOccupied, true)
})

test('a demo start after a player game still runs the swapped engine', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const swapped = reducer(demo, { type: 'swapBoard', boardId: 'demo-slot-1' })

  const playing = reducer(swapped, { type: 'start' })
  assert.equal(playing.mainEngineId, railEngineIds[0])

  // The game-over screen hands back to the demo with the same engine.
  const over = { ...playing, phase: 'game-over', gameOverReady: true }
  const demoAgain = reducer(over, { type: 'demo' })

  assert.equal(demoAgain.phase, 'demo')
  assert.equal(demoAgain.mainEngineId, railEngineIds[0])
  // The fresh demo session starts with its seeded mino as well.
  assert.equal(filledCellCount(demoAgain.session.board), 1)
})

test('a level pick on the game-over screen starts a fresh board set', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const over = {
    ...createInitialState(deps, 'game-over', settings({ startingLevel: 2 })),
    gameOverReady: true,
  }

  const started = reducer(over, { type: 'setStartingLevel', level: 6 })

  assert.equal(started.phase, 'playing')
  assert.equal(started.session.statistics.level, 6)
  for (const board of started.demoBoards) {
    assert.equal(board.session.statistics.level, 6)
  }
  started.demoBoards.forEach((board, index) => {
    assert.notEqual(board.session.id, over.demoBoards[index].session.id)
  })
})

test('a finished main demo keeps the rail playing and waits for it', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const random = demoBoardByEngine(demo, railEngineIds[1])
  const advanced = replayDemoBoardStep(reducer, demo, random.id, 'H')
  const over = {
    ...advanced,
    phase: 'demo-over',
    session: { ...advanced.session, status: 'game-over' },
  }

  // The rail is still playing, so the restart delay cannot start a new cycle and
  // the finished main demo keeps its session and board.
  assert.equal(reducer(over, { type: 'demoRestart' }), over)

  // The rail keeps advancing while the main board holds its final board.
  const overRandom = over.demoBoards.find((board) => board.id === random.id)
  const stepped = reducer(over, demoBoardActionStep(overRandom, 'L'))

  assert.notEqual(
    stepped.demoBoards.find((board) => board.id === random.id).session,
    overRandom.session,
  )
  assert.equal(stepped.session, over.session)
  assert.equal(stepped.phase, 'demo-over')
})

test('a demo-board step advances only the addressed board', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const delphi = demoBoardByEngine(demo, railEngineIds[0])
  const random = demoBoardByEngine(demo, railEngineIds[1])

  const stepped = replayDemoBoardStep(reducer, demo, random.id, 'H')
  const steppedRandom = stepped.demoBoards.find(
    (board) => board.id === random.id,
  )

  assert.notEqual(steppedRandom.session, random.session)
  assert.equal(steppedRandom.session.statistics.actions.drops, 1)
  assert.equal(
    stepped.demoBoards.find((board) => board.id === delphi.id),
    delphi,
  )
  assert.equal(stepped.session, demo.session)
  assert.equal(stepped.phase, 'demo')
})

test('a stale demo-board step is ignored', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const delphi = demoBoardByEngine(demo, railEngineIds[0])

  for (const overrides of [
    { sessionId: 'session-missing' },
    { pieceIndex: delphi.session.nextPieceIndex - 1 },
    { boardId: 'demo-missing' },
  ]) {
    assert.equal(
      reducer(demo, demoBoardActionStep(delphi, 'H', overrides)),
      demo,
    )
  }

  // A gravity step for a board that does not exist changes nothing either.
  assert.equal(reducer(demo, demoTickAction('demo-missing')), demo)
})

test('a finished demo board keeps its final board and ignores steps', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const finished = {
    ...demo,
    demoBoards: demo.demoBoards.map((board, index) =>
      index === 0
        ? { ...board, session: { ...board.session, status: 'game-over' } }
        : board,
    ),
  }

  const stepped = reducer(
    finished,
    demoBoardActionStep(finished.demoBoards[0], 'H'),
  )

  assert.equal(stepped, finished)
  // Gravity is ignored for the finished board as well.
  assert.equal(
    reducer(finished, demoTickAction(finished.demoBoards[0].id)),
    finished,
  )
  assert.equal(stepped.demoBoards[0].session.status, 'game-over')
})

test('demo-board steps run through the engine at the board\'s own level', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing', settings({ startingLevel: 4 }))
  const board = demoBoardByEngine(playing, railEngineIds[1])
  const { row, column } = board.session.activePiece.origin

  const stepped = replayDemoBoardStep(reducer, playing, board.id, 'L')
  const steppedBoard = stepped.demoBoards.find((entry) => entry.id === board.id)

  // One action plus one gravity tick, on that board's own session.
  assert.equal(steppedBoard.session.activePiece.origin.row, row + 1)
  assert.equal(steppedBoard.session.activePiece.origin.column, column - 1)
  assert.equal(steppedBoard.session.statistics.actions.moves, 1)
  assert.equal(steppedBoard.session.statistics.level, 4)
})

test('player actions leave the demo boards unchanged', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  for (const action of [
    { type: 'move', direction: 'left' },
    { type: 'rotate' },
    { type: 'tick' },
    { type: 'drop' },
    { type: 'pause' },
  ]) {
    assert.equal(reducer(playing, action).demoBoards, playing.demoBoards)
  }
})

test('a fresh session starts with zeroed action and per-piece statistics', () => {
  const state = gameState()

  assert.deepEqual(state.session.statistics.actions, {
    moves: 0,
    rotates: 0,
    drops: 0,
  })
  assert.equal(
    Object.keys(state.session.statistics.pieceCounts).length,
    PIECE_CATALOG.length,
  )
  for (const piece of PIECE_CATALOG) {
    assert.equal(state.session.statistics.pieceCounts[piece.key], 0)
  }
})

test('player actions increment the session action counts', () => {
  const deps = createDeps([6])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  const moved = reducer(playing, { type: 'move', direction: 'left' })
  const movedRight = reducer(moved, { type: 'move', direction: 'right' })
  const rotated = reducer(movedRight, { type: 'rotate' })
  const dropped = reducer(rotated, { type: 'drop' })

  assert.deepEqual(dropped.session.statistics.actions, {
    moves: 2,
    rotates: 1,
    drops: 1,
  })
})

test('a settled piece increments its own per-piece count', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  // Hard drop lowers the piece but does not lock it on an empty board.
  const dropped = reducer(playing, { type: 'drop' })
  assert.equal(dropped.session.statistics.blocks, 0)
  assert.equal(dropped.session.statistics.pieceCounts['1Line'], 0)

  // The next tick cannot move down, so the piece locks and spawns the next.
  const settled = reducer(dropped, { type: 'tick' })
  assert.equal(settled.session.statistics.blocks, 1)
  assert.equal(settled.session.statistics.pieceCounts['1Line'], 1)

  for (const piece of PIECE_CATALOG) {
    if (piece.key !== '1Line') {
      assert.equal(settled.session.statistics.pieceCounts[piece.key], 0)
    }
  }
})

test('the demo accumulates statistics on its own session', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')

  const moved = reducer(demo, { type: 'move', direction: 'left' })
  assert.equal(moved.session.statistics.actions.moves, 1)

  const dropped = reducer(moved, { type: 'drop' })
  const settled = reducer(dropped, { type: 'tick' })

  assert.equal(settled.session.statistics.actions.drops, 1)
  assert.equal(settled.session.statistics.pieceCounts['1Line'], 1)
})

test('starting a new game resets the session statistics', () => {
  const deps = createDeps([6])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  const moved = reducer(playing, { type: 'move', direction: 'right' })
  const rotated = reducer(moved, { type: 'rotate' })
  const dropped = reducer(rotated, { type: 'drop' })

  assert.deepEqual(dropped.session.statistics.actions, {
    moves: 1,
    rotates: 1,
    drops: 1,
  })

  const restarted = reducer(dropped, { type: 'restart' })
  assert.deepEqual(restarted.session.statistics.actions, {
    moves: 0,
    rotates: 0,
    drops: 0,
  })
  assert.equal(restarted.session.statistics.pieceCounts['4T'], 0)
})
test('changing the level during the attract demo retunes every demo board', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo', settings({ startingLevel: 2 }))

  const retuned = reducer(demo, { type: 'setStartingLevel', level: 5 })

  assert.equal(retuned.phase, 'demo')
  assert.equal(retuned.settings.startingLevel, 5)
  assert.equal(retuned.session.statistics.level, 5)
  for (const board of retuned.demoBoards) {
    assert.equal(board.session.statistics.level, 5)
  }
  // The same sessions keep playing; only their level changes.
  retuned.demoBoards.forEach((board, index) => {
    assert.equal(board.session.id, demo.demoBoards[index].session.id)
    assert.equal(
      board.session.board.height,
      demo.demoBoards[index].session.board.height,
    )
  })
})

test('raising the level during a player game leaves the demo boards alone', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(
    deps,
    'playing',
    settings({ startingLevel: 2 }),
  )

  const raised = reducer(playing, { type: 'setStartingLevel', level: 4 })

  assert.equal(raised.session.statistics.level, 4)
  assert.equal(raised.demoBoards, playing.demoBoards)
})

test('the level step keys retune the demo boards while the demo runs', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo', settings({ startingLevel: 3 }))

  const raised = reducer(demo, { type: 'increaseLevel' })
  for (const board of raised.demoBoards) {
    assert.equal(board.session.statistics.level, 4)
  }

  const lowered = reducer(raised, { type: 'decreaseLevel' })
  for (const board of lowered.demoBoards) {
    assert.equal(board.session.statistics.level, 3)
  }
})

test('a level chosen during the demo delay retunes the demo boards at once', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo', settings({ startingLevel: 2 }))
  const over = {
    ...demo,
    phase: 'demo-over',
    session: { ...demo.session, status: 'game-over' },
  }

  const chosen = reducer(over, { type: 'setStartingLevel', level: 7 })

  // The finished demo keeps the level it played at; the rail, still playing,
  // follows the chosen level immediately.
  assert.equal(chosen.phase, 'demo-over')
  assert.equal(chosen.session.statistics.level, 2)
  for (const board of chosen.demoBoards) {
    assert.equal(board.session.statistics.level, 7)
  }
})


test('double-clicking a demo board exchanges it with the main board', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const first = demoBoardByEngine(demo, railEngineIds[0])
  const second = demoBoardByEngine(demo, railEngineIds[1])

  // The main board opens on pentix, so the second slot is a real exchange.
  const swapped = reducer(demo, { type: 'swapBoard', boardId: second.id })

  // The clicked board's session and engine take over the main board.
  assert.equal(swapped.phase, 'demo')
  assert.equal(swapped.session, second.session)
  assert.equal(swapped.mainEngineId, railEngineIds[1])

  // The main board's session and engine land in that rail slot, under its id.
  const received = swapped.demoBoards.find((board) => board.id === second.id)
  assert.equal(received.id, 'demo-slot-2')
  assert.equal(received.session, demo.session)
  assert.equal(received.engineId, 'pentix')

  // The other slot, the shared game, and the board order are untouched.
  const untouchedFirst = swapped.demoBoards.find(
    (board) => board.id === first.id,
  )
  assert.equal(untouchedFirst, first)
  assert.equal(untouchedFirst.engineId, railEngineIds[0])
  assert.equal(swapped.game, demo.game)
  assert.deepEqual(
    swapped.demoBoards.map((board) => board.id),
    railEngineIds.map((_, index) => `demo-slot-${index + 1}`),
  )

  // A second swap with the same slot restores the original assignment.
  const back = reducer(swapped, { type: 'swapBoard', boardId: second.id })
  const restored = back.demoBoards.find((board) => board.id === second.id)
  assert.equal(back.session, demo.session)
  assert.equal(back.mainEngineId, 'pentix')
  assert.equal(restored.session, second.session)
  assert.equal(restored.engineId, railEngineIds[1])
})

test('a swap is ignored while a player game owns the main board', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)

  for (const phase of ['playing', 'paused', 'game-over']) {
    const state = createInitialState(deps, phase)
    assert.equal(
      reducer(state, { type: 'swapBoard', boardId: 'demo-slot-1' }),
      state,
    )
  }

  const demo = createInitialState(deps, 'demo')
  assert.equal(reducer(demo, { type: 'swapBoard', boardId: 'demo-slot-13' }), demo)
})

test('a finished demo board can be swapped in and waits for the rail', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const random = demoBoardByEngine(demo, railEngineIds[1])
  const finished = {
    ...demo,
    demoBoards: demo.demoBoards.map((board) =>
      board.id === random.id
        ? { ...board, session: { ...board.session, status: 'game-over' } }
        : board,
    ),
  }

  const swapped = reducer(finished, { type: 'swapBoard', boardId: random.id })
  const received = swapped.demoBoards.find((board) => board.id === random.id)

  assert.equal(swapped.phase, 'demo-over')
  assert.equal(swapped.session.status, 'game-over')
  assert.equal(swapped.mainEngineId, railEngineIds[1])
  // The active main session keeps playing in the freed slot.
  assert.equal(received.session, demo.session)
  assert.equal(received.session.status, 'active')
  assert.equal(received.engineId, 'pentix')

  // That session now holds the gate: the finished demo cannot restart yet.
  assert.equal(reducer(swapped, { type: 'demoRestart' }), swapped)

  const allOver = {
    ...swapped,
    demoBoards: swapped.demoBoards.map((board) => ({
      ...board,
      session: { ...board.session, status: 'game-over' },
    })),
  }
  const restarted = reducer(allOver, { type: 'demoRestart' })

  assert.equal(restarted.phase, 'demo')
  assert.equal(restarted.session.status, 'active')
  assert.notEqual(restarted.session.id, swapped.session.id)
  assert.equal(restarted.mainEngineId, railEngineIds[1])
  // The new cycle reassigns the rail in selected order.
  assert.deepEqual(
    restarted.demoBoards.map((board) => board.engineId),
    railEngineIds,
  )
})

test('a fresh board set keeps the swapped engine and re-applies the rail slots', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const swapped = reducer(demo, { type: 'swapBoard', boardId: 'demo-slot-1' })
  assert.equal(swapped.mainEngineId, railEngineIds[0])

  const started = reducer(swapped, { type: 'start' })
  assert.equal(started.phase, 'playing')
  // A player game must not throw the player's chosen demo engine away.
  assert.equal(started.mainEngineId, railEngineIds[0])
  assert.deepEqual(
    started.demoBoards.map((board) => board.engineId),
    railEngineIds,
  )
  assert.deepEqual(
    started.demoBoards.map((board) => board.id),
    railEngineIds.map((_, index) => `demo-slot-${index + 1}`),
  )

  const restarted = reducer(swapped, { type: 'restart' })
  assert.equal(restarted.mainEngineId, railEngineIds[0])
  assert.deepEqual(
    restarted.demoBoards.map((board) => board.engineId),
    railEngineIds,
  )
})

test('steps planned before a swap are ignored after it', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const delphi = demoBoardByEngine(demo, railEngineIds[0])
  const random = demoBoardByEngine(demo, railEngineIds[1])
  const mainStep = demoActionStep(demo, 'H')
  const slotStep = demoBoardActionStep(delphi, 'H')

  const swapped = reducer(demo, { type: 'swapBoard', boardId: delphi.id })

  // Neither plan matches the session that now sits at its old address.
  assert.equal(reducer(swapped, mainStep), swapped)
  assert.equal(reducer(swapped, slotStep), swapped)

  // A step planned for the swapped-in session advances only its slot.
  const received = swapped.demoBoards.find((board) => board.id === delphi.id)
  const forSlot = demoBoardActionStep(received, 'H')
  const stepped = reducer(swapped, forSlot)

  assert.notEqual(
    stepped.demoBoards.find((board) => board.id === delphi.id).session,
    received.session,
  )
  assert.equal(stepped.session, swapped.session)
  assert.equal(
    stepped.demoBoards.find((board) => board.id === random.id),
    random,
  )
})

test('a level change after a swap retunes the rail and keeps the engines', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo', settings({ startingLevel: 2 }))
  const random = demoBoardByEngine(demo, railEngineIds[1])
  const swapped = reducer(demo, { type: 'swapBoard', boardId: random.id })

  const retuned = reducer(swapped, { type: 'setStartingLevel', level: 7 })

  assert.equal(retuned.phase, 'demo')
  assert.equal(retuned.session.statistics.level, 7)
  for (const board of retuned.demoBoards) {
    assert.equal(board.session.statistics.level, 7)
  }
  assert.equal(retuned.mainEngineId, railEngineIds[1])
  const swappedEngines = [...railEngineIds]
  swappedEngines[1] = 'pentix'
  assert.deepEqual(
    retuned.demoBoards.map((board) => board.engineId),
    swappedEngines,
  )
})

test('a swapped-in main demo restarts after the whole board set ends', () => {
  const deps = createDeps([0, 1])
  const reducer = createGameReducer(deps)
  const demo = createInitialState(deps, 'demo')
  const swapped = reducer(demo, { type: 'swapBoard', boardId: 'demo-slot-1' })
  const over = {
    ...swapped,
    session: { ...swapped.session, status: 'game-over' },
  }

  const next = reducer(over, { type: 'tick' })

  assert.equal(next.phase, 'demo-over')
  assert.equal(next.mainEngineId, railEngineIds[0])
  assert.equal(next.session.id, swapped.session.id)
  // No player-facing cooldown is armed for the attract loop.
  assert.equal(next.gameOverReady, true)
  // The rail is still playing, so the finished demo keeps its board.
  assert.equal(reducer(next, { type: 'demoRestart' }), next)

  const finished = {
    ...next,
    demoBoards: next.demoBoards.map((board) => ({
      ...board,
      session: { ...board.session, status: 'game-over' },
    })),
  }
  const restarted = reducer(finished, { type: 'demoRestart' })

  assert.equal(restarted.phase, 'demo')
  assert.equal(restarted.session.status, 'active')
  assert.notEqual(restarted.session.id, swapped.session.id)
  assert.equal(restarted.mainEngineId, railEngineIds[0])
})

test('the main board names the player or the demo engine', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const playing = createInitialState(deps, 'playing')

  assert.equal(mainBoardName(playing), 'Player01')
  assert.equal(mainBoardName({ ...playing, phase: 'paused' }), 'Player01')
  assert.equal(mainBoardName({ ...playing, phase: 'game-over' }), 'Player01')

  const demo = createInitialState(deps, 'demo')
  assert.equal(mainBoardName(demo), 'Pentix')
  assert.equal(mainBoardName({ ...demo, phase: 'demo-over' }), 'Pentix')

  const second = demoBoardByEngine(demo, railEngineIds[1])
  const swapped = reducer(demo, { type: 'swapBoard', boardId: second.id })
  assert.equal(mainBoardName(swapped), getDemoEngine(railEngineIds[1]).name)
})

const UTC_DATE = '2026-11-29T10:00:00.000Z'

test('a UTC date displays in the browser zone', () => {
  assert.equal(DEFAULT_LOCAL_DATE_FORMAT, 'yyyy-LL-dd HH:mm')
  assert.equal(
    formatLocalDateTime(UTC_DATE),
    formatUtcDateInZone(UTC_DATE, {
      timeZone: browserTimeZone(),
      locale: navigator.language,
      format: DEFAULT_LOCAL_DATE_FORMAT,
    }),
  )
  assert.match(formatLocalDateTime(UTC_DATE), /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
})

test('a named zone decides the displayed wall clock', () => {
  assert.equal(
    formatUtcDateInZone(UTC_DATE, {
      timeZone: 'Asia/Tokyo',
      locale: 'en-GB',
      format: 'yyyy-LL-dd HH:mm',
    }),
    '2026-11-29 19:00',
  )
  assert.equal(
    formatUtcDateInZone(UTC_DATE, {
      timeZone: 'Europe/Saratov',
      locale: 'en-GB',
      format: 'yyyy-LL-dd HH:mm',
    }),
    '2026-11-29 14:00',
  )
})

test('a value outside the UTC date form reaches the view unchanged', () => {
  assert.equal(formatLocalDateTime('not-a-date'), 'not-a-date')
  assert.equal(
    formatLocalDateTime('2026-11-29T10:00:00'),
    '2026-11-29T10:00:00',
  )
  assert.equal(
    formatLocalDateTime('2026-11-29T14:00:00.000+04:00'),
    '2026-11-29T14:00:00.000+04:00',
  )
})

// --- Browser logger --------------------------------------------------------

const FIXED_CLIENT_LOG_TIME = '2026-11-30T10:00:00.000Z'

/** A console that keeps every line it receives. */
function stubConsole() {
  const lines = []

  return {
    lines,
    debug: (...args) => lines.push(['debug', ...args]),
    info: (...args) => lines.push(['info', ...args]),
    warn: (...args) => lines.push(['warn', ...args]),
    error: (...args) => lines.push(['error', ...args]),
  }
}

/** Options that never touch a real timer or the network. */
function browserLoggerOptions(overrides = {}) {
  return {
    level: 'debug',
    batchSize: 10,
    flushIntervalMs: 1000,
    clock: () => new Date(FIXED_CLIENT_LOG_TIME),
    schedule: () => 0,
    cancelSchedule: () => {},
    send: async () => true,
    ...overrides,
  }
}

test('a browser log call writes the console line and the record', () => {
  const target = stubConsole()
  const logger = createBrowserLogger(
    browserLoggerOptions({ console: target }),
  )

  logger.info('Game started', { level: 9 })

  assert.equal(target.lines.length, 1)
  assert.equal(target.lines[0][0], 'info')
  assert.equal(target.lines[0][1], 'Game started')

  const records = logger.pendingRecords
  assert.equal(records.length, 1)
  assert.equal(records[0].level, 'info')
  assert.deepEqual(records[0].context, { level: 9 })
  assert.equal(records[0].time, FIXED_CLIENT_LOG_TIME)
})

test('a browser record below the level writes nothing', () => {
  const target = stubConsole()
  const logger = createBrowserLogger(
    browserLoggerOptions({ console: target, level: 'warn' }),
  )

  logger.debug('debug line')
  logger.warn('warn line')

  assert.equal(target.lines.length, 1)
  assert.equal(target.lines[0][0], 'warn')
  assert.equal(logger.pendingRecords.length, 1)
})

test('the browser buffer drops the oldest record', () => {
  const logger = createBrowserLogger(
    browserLoggerOptions({ console: stubConsole(), maxRecordCount: 2 }),
  )

  logger.info('first')
  logger.info('second')
  logger.info('third')

  const messages = logger.pendingRecords.map((record) => record.message)
  assert.deepEqual(messages, ['second', 'third'])
})

test('the batch size triggers one request', async () => {
  const requests = []
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: stubConsole(),
      batchSize: 2,
      send: async (request) => {
        requests.push(request)
        return true
      },
    }),
  )

  logger.info('first')
  logger.info('second')
  await logger.flush()

  assert.equal(requests.length, 1)
  assert.equal(requests[0].records.length, 2)
  assert.equal(requests[0].endpoint, '/v1/client-logs')
  assert.equal(logger.pendingRecords.length, 0)
})

test('the client log endpoint follows the configured origin', () => {
  assert.equal(
    clientLogEndpoint('http://127.0.0.1:3100'),
    'http://127.0.0.1:3100/v1/client-logs',
  )
  assert.equal(
    clientLogEndpoint('http://127.0.0.1:3100/'),
    'http://127.0.0.1:3100/v1/client-logs',
  )
  assert.equal(clientLogEndpoint(''), '/v1/client-logs')
  assert.equal(configuredServerOrigin(), '')
})

test('a failed browser flush keeps the page running and warns once', async () => {
  const target = stubConsole()
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: target,
      send: async () => {
        throw new Error('offline')
      },
    }),
  )

  logger.info('first')
  await logger.flush()

  assert.equal(logger.pendingRecords.length, 0)
  assert.equal(target.lines.length, 2)
  assert.equal(target.lines[1][0], 'warn')

  logger.info('second')
  await logger.flush()

  assert.equal(
    target.lines.filter((line) => line[0] === 'warn').length,
    1,
  )
})

test('a rejected batch is dropped after one warning', async () => {
  const target = stubConsole()
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: target,
      send: async () => false,
    }),
  )

  logger.warn('line')
  await logger.flush()

  assert.equal(logger.pendingRecords.length, 0)
  assert.equal(target.lines.filter((line) => line[0] === 'warn').length, 2)
})


test('a browser error line carries the error beside the message and context', () => {
  const target = stubConsole()
  const logger = createBrowserLogger(browserLoggerOptions({ console: target }))

  logger.error('Request failed', new Error('boom'), { userId: 'u-1' })

  assert.equal(target.lines.length, 1)
  assert.equal(target.lines[0][0], 'error')
  assert.equal(target.lines[0][1], 'Request failed')
  assert.equal(target.lines[0][2].message, 'boom')
  assert.deepEqual(target.lines[0][3], { userId: 'u-1' })

  const [record] = logger.pendingRecords
  assert.equal(record.level, 'error')
  assert.equal(record.error.name, 'Error')
  assert.equal(record.error.message, 'boom')
  assert.deepEqual(record.context, { userId: 'u-1' })
})

test('two browser loggers keep different correlation ids', () => {
  const first = createBrowserLogger(
    browserLoggerOptions({ console: stubConsole() }),
  )
  const second = createBrowserLogger(
    browserLoggerOptions({ console: stubConsole() }),
  )

  assert.equal(typeof first.correlationId, 'string')
  assert.ok(first.correlationId.length > 0)
  assert.notEqual(first.correlationId, second.correlationId)
})

test('a browser logger keeps the correlation id of its options', async () => {
  const requests = []
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: stubConsole(),
      correlationId: 'run-42',
      send: async (request) => {
        requests.push(request)
        return true
      },
    }),
  )

  logger.info('line')
  await logger.flush()

  assert.equal(logger.correlationId, 'run-42')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].correlationId, 'run-42')
})

test('the default browser send puts the correlation id in the header', async () => {
  const requests = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    requests.push({ url, init })
    return { status: 202 }
  }

  try {
    const logger = createBrowserLogger(
      browserLoggerOptions({
        console: stubConsole(),
        correlationId: 'run-42',
        send: undefined,
      }),
    )
    logger.info('line')
    await logger.flush()
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, '/v1/client-logs')
  assert.equal(requests[0].init.headers['x-correlation-id'], 'run-42')
})

test('a sink receives each kept record in call order', () => {
  const seen = []
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: stubConsole(),
      onRecord: (record) => seen.push(record.message),
    }),
  )

  logger.info('first')
  logger.warn('second')

  assert.deepEqual(seen, ['first', 'second'])
})

test('a sink below the level receives nothing', () => {
  const seen = []
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: stubConsole(),
      level: 'warn',
      onRecord: (record) => seen.push(record.message),
    }),
  )

  logger.debug('dropped')

  assert.deepEqual(seen, [])
})

test('a throwing sink cannot break a log call', () => {
  const target = stubConsole()
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: target,
      onRecord: () => {
        throw new Error('sink failed')
      },
    }),
  )

  logger.info('line')

  assert.equal(target.lines.length, 1)
  assert.equal(logger.pendingRecords.length, 1)
})


/** One demo board state with only the fields the event table reads. */
function demoBoardState(status, statistics) {
  return {
    id: 'demo-1',
    engineId: 'delphi5',
    session: { status, statistics },
  }
}

function stateWithStatistics(state, statistics) {
  return {
    ...state,
    session: { ...state.session, statistics: { ...state.session.statistics, ...statistics } },
  }
}

test('a game start writes one record with the session level', () => {
  const previous = gameState('demo')
  const next = gameState('playing')

  const event = describeGameEvent(previous, next)

  assert.equal(event.level, 'info')
  assert.equal(event.message, 'Game started')
  assert.equal(event.context.level, next.session.statistics.level)
})

test('a restart from game over writes Game restarted', () => {
  const previous = gameState('game-over')
  const next = gameState('playing')

  const event = describeGameEvent(previous, next)

  assert.equal(event.message, 'Game restarted')
  assert.equal(event.level, 'info')
})

test('a pause and a resume write their records', () => {
  const playing = gameState('playing')
  const paused = gameState('paused')

  assert.equal(describeGameEvent(playing, paused).message, 'Game paused')
  assert.equal(describeGameEvent(paused, playing).message, 'Game resumed')
})

test('a demo pause and a demo resume write their records', () => {
  const demo = gameState('demo')
  const paused = gameState('demo-paused')

  const pauseEvent = describeGameEvent(demo, paused)
  assert.equal(pauseEvent.message, 'Demo paused')
  assert.equal(pauseEvent.context.engineId, demo.mainEngineId)

  const resumeEvent = describeGameEvent(paused, demo)
  assert.equal(resumeEvent.message, 'Demo resumed')
  assert.equal(resumeEvent.context.engineId, demo.mainEngineId)
})

test('a game over carries the result counts', () => {
  const previous = stateWithStatistics(
    gameState('playing'),
    { score: 120, level: 5, clearedLines: 3, blocks: 20 },
  )
  const next = { ...previous, phase: 'game-over' }

  const event = describeGameEvent(previous, next)

  assert.equal(event.message, 'Game over')
  assert.deepEqual(event.context, {
    score: 120,
    level: 5,
    clearedLineCount: 3,
    blockCount: 20,
  })
})

test('the demo phases write their records', () => {
  const demo = gameState('demo')
  const demoOver = gameState('demo-over')

  const started = describeGameEvent(
    gameState('playing'),
    demo,
  )
  assert.equal(started.message, 'Demo started')
  assert.equal(started.context.engineId, demo.mainEngineId)

  const finished = describeGameEvent(demo, demoOver)
  assert.equal(finished.message, 'Demo finished')
  assert.equal(finished.context.demoBoardCount, demoOver.demoBoards.length)

  assert.equal(describeGameEvent(demoOver, demo).message, 'Demo restarted')
})

test('a settings change writes one record', () => {
  const previous = gameState('demo')

  const rotation = describeGameEvent(previous, {
    ...previous,
    settings: { ...previous.settings, rotateDirection: 'clockwise' },
  })
  assert.equal(rotation.message, 'Rotation direction changed')
  assert.equal(rotation.context.rotateDirection, 'clockwise')

  const nextPiece = describeGameEvent(previous, {
    ...previous,
    settings: { ...previous.settings, showNextPiece: true },
  })
  assert.equal(nextPiece.message, 'Next piece display changed')
  assert.equal(nextPiece.context.showNextPiece, true)

  const startingLevel = describeGameEvent(previous, {
    ...previous,
    settings: { ...previous.settings, startingLevel: 3 },
  })
  assert.equal(startingLevel.message, 'Starting level changed')
  assert.equal(startingLevel.context.level, 3)
})

test('a session level change writes one debug record', () => {
  const previous = gameState('playing')
  const next = stateWithStatistics(previous, { level: 4 })

  const event = describeGameEvent(previous, next)

  assert.equal(event.level, 'debug')
  assert.equal(event.message, 'Level changed')
  assert.equal(event.context.level, 4)
})

test('a phase change wins over a settings change', () => {
  const previous = gameState('demo')
  const next = {
    ...gameState('playing'),
    settings: { ...previous.settings, rotateDirection: 'clockwise' },
  }

  const event = describeGameEvent(previous, next)

  assert.equal(event.message, 'Game started')
})

test('a quiet tick writes nothing', () => {
  const previous = gameState('playing')
  const next = {
    ...previous,
    session: {
      ...previous.session,
      nextPieceIndex: previous.session.nextPieceIndex + 1,
    },
  }

  assert.equal(describeGameEvent(previous, next), undefined)
})

test('a finished demo board writes one record', () => {
  const statistics = { score: 10, level: 3, clearedLines: 2, blocks: 9 }
  const active = demoBoardState('active', statistics)
  const over = demoBoardState('game-over', {
    ...statistics,
    score: 42,
    clearedLines: 5,
  })

  const event = describeDemoBoardEvent(active, over)

  assert.equal(event.level, 'info')
  assert.equal(event.message, 'Demo board finished')
  assert.deepEqual(event.context, {
    boardId: 'demo-1',
    engineId: 'delphi5',
    score: 42,
    level: 3,
    clearedLineCount: 5,
  })
})

test('an active demo board writes nothing while it plays', () => {
  const statistics = { score: 10, level: 3, clearedLines: 2, blocks: 9 }
  const first = demoBoardState('active', statistics)
  const second = demoBoardState('active', { ...statistics, score: 20 })

  assert.equal(describeDemoBoardEvent(first, second), undefined)
})

// --- Client error reporter ------------------------------------------------

/** A Sentry client that keeps every call. */
function stubSentryClient() {
  const tags = []
  const extras = []
  const messages = []
  const errors = []
  const breadcrumbs = []

  return {
    tags,
    extras,
    messages,
    errors,
    breadcrumbs,
    setTags(value) {
      tags.push(value)
      return this
    },
    setTag(key, value) {
      tags.push({ [key]: value })
      return this
    },
    setExtras(value) {
      extras.push(value)
      return this
    },
    captureMessage(message, level) {
      messages.push({ message, level })
    },
    report(error) {
      errors.push(error)
    },
    addBreadcrumb(breadcrumb) {
      breadcrumbs.push(breadcrumb)
    },
  }
}

/** Reporter options that never reach the network. */
function sentryReporterOptions(overrides = {}) {
  return {
    dsn: 'https://key@example.com/42',
    environment: '',
    correlationId: 'run-42',
    pageUrl: 'http://localhost:5173/',
    ...overrides,
  }
}

test('a configured DSN builds one enabled reporter', () => {
  const client = stubSentryClient()
  const reporter = createMicroSentryReporter(sentryReporterOptions({ client }))

  assert.equal(reporter.enabled, true)

  reporter.reportError(new Error('boom'))

  assert.equal(client.errors.length, 1)
})

test('an empty DSN disables the reporter', () => {
  const reporter = createMicroSentryReporter(sentryReporterOptions({ dsn: '' }))

  assert.equal(reporter.enabled, false)
  assert.doesNotThrow(() => {
    reporter.reportError(new Error('boom'))
    reporter.reportMessage('line', 'info')
    reporter.addBreadcrumb({
      time: FIXED_CLIENT_LOG_TIME,
      level: 'info',
      message: 'line',
    })
    reporter.setPhase('playing')
  })
})

test('a client failure reaches no caller', () => {
  const throwClient = () => {
    throw new Error('client failure')
  }
  const reporter = createMicroSentryReporter(
    sentryReporterOptions({
      client: {
        setTags: throwClient,
        setTag: throwClient,
        setExtras: throwClient,
        captureMessage: throwClient,
        report: throwClient,
        addBreadcrumb: throwClient,
      },
    }),
  )

  assert.doesNotThrow(() => {
    reporter.reportError(new Error('boom'))
    reporter.reportMessage('line', 'warn')
    reporter.addBreadcrumb({
      time: FIXED_CLIENT_LOG_TIME,
      level: 'error',
      message: 'line',
    })
    reporter.setPhase('playing')
  })
})

test('an error event carries the page tags and the report context', () => {
  const client = stubSentryClient()
  const reporter = createMicroSentryReporter(sentryReporterOptions({ client }))

  reporter.reportError(new Error('boom'), { score: 120 })

  assert.deepEqual(client.tags[0], {
    correlationId: 'run-42',
    app: 'pentix-web',
    url: 'http://localhost:5173/',
  })
  assert.deepEqual(client.extras[0], { score: 120 })
  assert.equal(client.errors.length, 1)
})

test('the phase tag follows the last phase', () => {
  const client = stubSentryClient()
  const reporter = createMicroSentryReporter(sentryReporterOptions({ client }))

  reporter.setPhase('playing')
  reporter.reportError(new Error('boom'))

  assert.deepEqual(client.tags[1], { phase: 'playing' })
})

test('a warn message uses the warning severity', () => {
  const client = stubSentryClient()
  const reporter = createMicroSentryReporter(sentryReporterOptions({ client }))

  reporter.reportMessage('Delivery failed', 'warn')

  assert.deepEqual(client.messages[0], {
    message: 'Delivery failed',
    level: 'warning',
  })
})

test('a string reason becomes an error with that text', () => {
  const client = stubSentryClient()
  const reporter = createMicroSentryReporter(sentryReporterOptions({ client }))

  reporter.reportError('boom')

  assert.ok(client.errors[0] instanceof Error)
  assert.equal(client.errors[0].message, 'boom')
})

test('an error-like object keeps its name, message, and stack', () => {
  const client = stubSentryClient()
  const reporter = createMicroSentryReporter(sentryReporterOptions({ client }))

  reporter.reportError({
    name: 'DemoError',
    message: 'plan failed',
    stack: 'at plan',
  })

  assert.ok(client.errors[0] instanceof Error)
  assert.equal(client.errors[0].name, 'DemoError')
  assert.equal(client.errors[0].message, 'plan failed')
  assert.equal(client.errors[0].stack, 'at plan')
})

test('an info record becomes one breadcrumb', () => {
  const client = stubSentryClient()
  const reporter = createMicroSentryReporter(sentryReporterOptions({ client }))

  reporter.addBreadcrumb({
    time: FIXED_CLIENT_LOG_TIME,
    level: 'info',
    message: 'Game started',
    context: { level: 9 },
  })

  assert.equal(client.breadcrumbs.length, 1)
  assert.deepEqual(client.breadcrumbs[0], {
    category: 'log',
    message: 'Game started',
    level: 'info',
    data: { level: 9, time: FIXED_CLIENT_LOG_TIME },
  })
})

test('an error record carries the error severity', () => {
  const client = stubSentryClient()
  const reporter = createMicroSentryReporter(sentryReporterOptions({ client }))

  reporter.addBreadcrumb({
    time: FIXED_CLIENT_LOG_TIME,
    level: 'error',
    message: 'Game failed',
    error: { name: 'Error', message: 'boom' },
  })

  assert.equal(client.breadcrumbs[0].level, 'error')
})

test('a breadcrumb keeps the batch unchanged', async () => {
  const client = stubSentryClient()
  const reporter = createMicroSentryReporter(sentryReporterOptions({ client }))
  const requests = []
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: stubConsole(),
      batchSize: 2,
      onRecord: (record) => reporter.addBreadcrumb(record),
      send: async (request) => {
        requests.push(request)
        return true
      },
    }),
  )

  logger.info('first')
  logger.info('second')
  await logger.flush()

  assert.equal(client.breadcrumbs.length, 2)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].records.length, 2)
})

test('the sentry build values default to empty strings', () => {
  assert.equal(configuredSentryDsn(), '')
  assert.equal(configuredSentryEnvironment(), '')

  const reporter = createMicroSentryReporter({
    dsn: configuredSentryDsn(),
    environment: configuredSentryEnvironment(),
    correlationId: 'run-42',
  })

  assert.equal(reporter.enabled, false)
})

// --- Client log delivery sink --------------------------------------------

test('the first failed flush calls the delivery sink once', async () => {
  const reasons = []
  const target = stubConsole()
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: target,
      send: async () => false,
      onDeliveryFailure: (reason) => reasons.push(reason),
    }),
  )

  logger.info('first')
  await logger.flush()

  assert.deepEqual(reasons, [false])
  assert.equal(target.lines.filter((line) => line[0] === 'warn').length, 1)
})

test('a second failed flush calls no delivery sink', async () => {
  const reasons = []
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: stubConsole(),
      send: async () => false,
      onDeliveryFailure: (reason) => reasons.push(reason),
    }),
  )

  logger.info('first')
  await logger.flush()
  logger.info('second')
  await logger.flush()

  assert.deepEqual(reasons, [false])
})

test('a successful flush calls no delivery sink', async () => {
  const reasons = []
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: stubConsole(),
      onDeliveryFailure: (reason) => reasons.push(reason),
    }),
  )

  logger.info('first')
  await logger.flush()

  assert.equal(reasons.length, 0)
})

test('a thrown send reaches the delivery sink', async () => {
  const failure = new Error('offline')
  const reasons = []
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: stubConsole(),
      send: async () => {
        throw failure
      },
      onDeliveryFailure: (reason) => reasons.push(reason),
    }),
  )

  logger.info('first')
  await logger.flush()

  assert.deepEqual(reasons, [failure])
})

test('a throwing delivery sink keeps the page running', async () => {
  const logger = createBrowserLogger(
    browserLoggerOptions({
      console: stubConsole(),
      send: async () => {
        throw new Error('offline')
      },
      onDeliveryFailure: () => {
        throw new Error('sink failure')
      },
    }),
  )

  logger.info('first')
  await logger.flush()

  assert.equal(logger.pendingRecords.length, 0)
})


/** One compact high-score entry as the server sends it. */
function highScoreWireEntry({
  sessionId = 'session-1',
  name = 'Ada',
  score = 1200,
  achievedAt = UTC_DATE,
  type = 'human',
} = {}) {
  return [sessionId, name, score, encodeTimestamp(Date.parse(achievedAt)), type]
}

/** One decoded high-score row. */
function highScoreRowFixture({
  sessionId = 'session-1',
  name = sessionId,
  score = 100,
  achievedAt = UTC_DATE,
  type = 'human',
} = {}) {
  return { sessionId, name, score, achievedAt, type }
}

test('the newest human row carries the marker', () => {
  const rows = [
    highScoreRowFixture({ sessionId: 'old', achievedAt: UTC_DATE }),
    highScoreRowFixture({ sessionId: 'new', achievedAt: '2026-11-30T09:00:00.000Z' }),
  ]

  assert.equal(latestHumanSessionId(rows), 'new')
})

test('an AI row cannot win the marker', () => {
  const rows = [
    highScoreRowFixture({ sessionId: 'human-1' }),
    highScoreRowFixture({
      sessionId: 'ai-1',
      type: 'ai',
      achievedAt: '2026-12-01T10:00:00.000Z',
    }),
  ]

  assert.equal(latestHumanSessionId(rows), 'human-1')
})

test('one date orders the marker by session id', () => {
  const rows = [
    highScoreRowFixture({ sessionId: 'b' }),
    highScoreRowFixture({ sessionId: 'a' }),
  ]

  assert.equal(latestHumanSessionId(rows), 'a')
})

test('an answer without a human row marks nothing', () => {
  assert.equal(
    latestHumanSessionId([highScoreRowFixture({ sessionId: 'ai-1', type: 'ai' })]),
    undefined,
  )
})

test('a later answer moves the marker', () => {
  const before = [highScoreRowFixture({ sessionId: 'old' })]
  const after = [
    highScoreRowFixture({ sessionId: 'old' }),
    highScoreRowFixture({
      sessionId: 'fresh',
      achievedAt: '2026-12-01T10:00:00.000Z',
    }),
  ]

  assert.equal(latestHumanSessionId(before), 'old')
  assert.equal(latestHumanSessionId(after), 'fresh')
})

test('the high-score endpoint names the requested table set', () => {
  assert.equal(
    highScoreEndpoint('http://127.0.0.1:3100', 'human'),
    'http://127.0.0.1:3100/v1/high-scores?type=human',
  )
  assert.equal(
    highScoreEndpoint('http://127.0.0.1:3100/', 'both'),
    'http://127.0.0.1:3100/v1/high-scores?type=both',
  )
  assert.equal(highScoreEndpoint('', 'human'), '/v1/high-scores?type=human')
  assert.equal(configuredServerOrigin(), '')
  assert.equal(highScoreListType(false), 'human')
  assert.equal(highScoreListType(true), 'both')
})

test('the replay target endpoint names the stored row', () => {
  assert.equal(
    replayTargetEndpoint('http://127.0.0.1:3100', 'session-1'),
    'http://127.0.0.1:3100/v1/high-scores/session-1/replay',
  )
  assert.equal(
    replayTargetEndpoint('http://127.0.0.1:3100/', 'session-1'),
    'http://127.0.0.1:3100/v1/high-scores/session-1/replay',
  )
  assert.equal(
    replayTargetEndpoint('', 'session-1'),
    '/v1/high-scores/session-1/replay',
  )
  assert.equal(
    replayTargetEndpoint('http://127.0.0.1:3100', 'a/b'),
    'http://127.0.0.1:3100/v1/high-scores/a%2Fb/replay',
  )
})

/** One compact game body as the replay target read answers it. */
function replayTargetWireBody(overrides = {}) {
  const game = createPentixGame({ id: 'game-1', selectPieceId: () => 3 })

  return {
    sessionId: 'session-1',
    game: {
      id: game.id,
      name: game.name,
      width: game.board.width,
      height: game.board.height,
      cells: encodeBoardCells(game.board),
      availablePieceIds: encodePieceIds(game.availablePieceIds),
      pieceIds: encodePieceIds(game.pieceIds),
    },
    level: 4,
    ...overrides,
  }
}

test('a replay target decodes its game and its level', () => {
  const body = replayTargetWireBody()
  const target = decodeReplayTarget(body)

  assert.equal(target.gameId, 'game-1')
  assert.equal(target.level, 4)
  assert.deepEqual(
    [...target.game.pieceIds],
    decodePieceIds(body.game.pieceIds),
  )
  assert.deepEqual(
    [...target.game.availablePieceIds],
    decodePieceIds(body.game.availablePieceIds),
  )
  assert.equal(target.game.board.width, DEFAULT_BOARD_SIZE.width)
  assert.equal(target.game.board.height, DEFAULT_BOARD_SIZE.height)
})

test('a replay target without a level answers none', () => {
  const body = replayTargetWireBody()
  delete body.level

  assert.equal('level' in decodeReplayTarget(body), false)
})

test('a bad replay target fails the read', async () => {
  const body = replayTargetWireBody()

  assert.throws(() => decodeReplayTarget('not-a-body'), /not an object/)
  assert.throws(
    () => decodeReplayTarget({ ...body, game: 'not-a-game' }),
    /holds no game/,
  )
  assert.throws(
    () => decodeReplayTarget({ ...body, game: { ...body.game, id: '' } }),
    /holds no game id/,
  )
  assert.throws(
    () => decodeReplayTarget({ ...body, level: 11 }),
    /level outside the range/,
  )
  assert.throws(
    () => decodeReplayTarget({ ...body, game: { ...body.game, cells: 'zzz' } }),
    /cell/i,
  )
  assert.throws(
    () =>
      decodeReplayTarget({
        ...body,
        game: { ...body.game, pieceIds: 'zzz' },
      }),
    /piece id/i,
  )

  await assert.rejects(
    fetchReplayTarget(async () => ({ status: 404, json: async () => body })),
    /answered status 404/,
  )
  const target = await fetchReplayTarget(async () => ({
    status: 200,
    json: async () => body,
  }))
  assert.equal(target.gameId, 'game-1')
})

test('the replay overlay joins one load and one countdown', () => {
  const target = { gameId: 'game-1', game: createPentixGame({ id: 'game-1' }) }

  assert.deepEqual(replayStartState('loading', undefined, 0), {
    status: 'loading',
  })
  assert.deepEqual(replayStartState('ready', target, REPLAY_COUNTDOWN_FROM), {
    status: 'countdown',
    target,
    value: REPLAY_COUNTDOWN_FROM,
  })
  assert.deepEqual(replayStartState('failed', undefined, 0), {
    status: 'failed',
  })
  // the answer that started the countdown ends the overlay after the last step
  assert.equal(replayStartState('ready', target, 0), undefined)
  assert.equal(replayStartState('idle', undefined, 0), undefined)

  // one step matches the game-over cooldown, and the countdown starts at three
  assert.equal(REPLAY_COUNTDOWN_STEP_MS, GAME_OVER_COOLDOWN_MS)
  assert.equal(REPLAY_COUNTDOWN_FROM, 3)
})

test('the play glyph is one short value', () => {
  assert.equal(typeof PLAY_GLYPH, 'string')
  assert.equal(PLAY_GLYPH.length, 1)
  assert.equal(PLAY_GLYPH.trim(), PLAY_GLYPH)
})

test('the row action label is compact and the headers are accessible only', () => {
  assert.equal(SCORE_OPEN_LABEL, '...')
  assert.deepEqual(SCORE_ACTION_HEADERS, {
    game: 'Game scores',
    play: 'Replay game',
  })
})

test('a stored row opens its game scores only while it has an action', () => {
  assert.equal(canOpenGameScores(false, false), true)
  assert.equal(canOpenGameScores(true, false), false)
  assert.equal(canOpenGameScores(false, true), false)
  assert.equal(canOpenGameScores(true, true), false)
})

test('the AI row uses a gray gradient and the action columns stay compact', () => {
  const css = readFileSync(
    new URL('../apps/pentix-web/src/App.css', import.meta.url),
    'utf8',
  )

  assert.match(css, /\.scores__row--ai td \{[\s\S]*?linear-gradient/)
  assert.match(css, /\.scores__game \{\s*width: 2\.2rem;/)
  assert.match(css, /\.scores__play \{\s*width: 2\.2rem;/)
})

test('the game dialog caches both types and filters them locally', () => {
  assert.equal(GAME_SCORE_READ_TYPE, 'both')

  const rows = Object.freeze([
    highScoreRowFixture({ sessionId: 'ai-1', type: 'ai' }),
    highScoreRowFixture({ sessionId: 'human-1' }),
    highScoreRowFixture({ sessionId: 'ai-2', type: 'ai' }),
  ])

  const humanRows = visibleGameScoreRows(rows, false)
  assert.deepEqual(
    humanRows.map((row) => row.sessionId),
    ['human-1'],
  )
  assert.equal(visibleGameScoreRows(rows, true), rows)
  assert.equal(GAME_HIGH_SCORE_ROW_COUNT, 20)
})

test('the high-score table is the first panel', () => {
  assert.equal(DEFAULT_RIGHT_PANEL, 'high-scores')
})

test('the score table skips a game tick when its rows stay unchanged', () => {
  const source = readFileSync(
    new URL('../apps/pentix-web/src/games/pentix/ScoreTable.tsx', import.meta.url),
    'utf8',
  )

  assert.match(source, /memo\(ScoreTableView, sameTableProps\)/)
  assert.match(source, /previous\.rows === next\.rows/)
  assert.match(source, /previous\.currentRow === next\.currentRow/)
  assert.match(source, /previous\.actionsDisabled === next\.actionsDisabled/)
})

test('a replay game over offers a new game rather than play again', () => {
  assert.equal(restartActionLabel(false), 'Play again')
  assert.equal(restartActionLabel(true), 'New game')
  assert.equal(restartActionTitle(false), 'Play again (Enter)')
  assert.equal(restartActionTitle(true), 'New game (Enter)')
})

test('a replay import body names the stored game and its engine', () => {
  const deps = createDeps([0])
  const game = createPentixGame({ id: 'stored-game', selectPieceId: () => 3 })
  const log = {
    openingLevel: 4,
    pieces: [{ pieceId: 3, actions: 'HT' }],
  }

  assert.deepEqual(buildSessionImportBody(game, log), {
    openingLevel: 4,
    pieceIds: [...game.pieceIds],
    pieces: ['HT'],
  })

  assert.deepEqual(
    buildSessionImportBody(game, log, { gameId: 'stored-game' }),
    {
      openingLevel: 4,
      pieceIds: [...game.pieceIds],
      pieces: ['HT'],
      gameId: 'stored-game',
    },
  )

  const rail = buildSessionImportBody(game, log, {
    gameId: 'stored-game',
    engineId: 'delphi5',
    seedColumn: 7,
  })
  assert.equal(rail.gameId, 'stored-game')
  assert.equal(rail.engineId, 'delphi5')
  assert.equal(rail.seedColumn, 7)

  const freshRail = buildSessionImportBody(game, log, {
    engineId: 'delphi5',
    seedColumn: 7,
  })
  assert.equal('gameId' in freshRail, false)
  assert.equal(freshRail.engineId, 'delphi5')
  assert.equal(freshRail.seedColumn, 7)
})

test('a replay import accepts 200 and 201 and refuses another status', async () => {
  const answer = {
    sessionId: 'session-1',
    score: 100,
    clearedLines: 1,
    blocks: 2,
    stored: false,
  }

  for (const status of [200, 201]) {
    const stored = await importSession(
      async () => ({ status, json: async () => answer }),
      '/v1/session-imports',
      { openingLevel: 1, pieceIds: [0, 0], pieces: ['H'] },
    )
    assert.equal(stored.sessionId, 'session-1')
    assert.equal(stored.stored, false)
  }

  await assert.rejects(
    importSession(
      async () => ({ status: 400, json: async () => answer }),
      '/v1/session-imports',
      { openingLevel: 1, pieceIds: [0, 0], pieces: ['H'] },
    ),
    (error) =>
      error instanceof SessionImportFailure && error.status === 400,
  )

  // a rail body sends no authorization header
  let headers
  await importSession(
    async (_endpoint, init) => {
      headers = init.headers
      return { status: 201, json: async () => answer }
    },
    '/v1/session-imports',
    { openingLevel: 1, pieceIds: [0, 0], pieces: ['H'], engineId: 'delphi5' },
  )
  assert.equal('authorization' in headers, false)
})

test('a pending replay start blocks the game keys', () => {
  const running = { textEntry: false, enabled: true, modalOpen: false }
  const pending = { textEntry: false, enabled: false, modalOpen: false }

  // the mapping alone would start a game from these phases
  assert.deepEqual(mapKeyToAction('Enter', 'game-over'), { type: 'start' })
  assert.deepEqual(mapKeyToAction(' ', 'game-over'), { type: 'demo' })
  assert.deepEqual(mapKeyToAction(' ', 'demo'), { type: 'start' })

  for (const [key, phase] of [
    ['Enter', 'game-over'],
    [' ', 'game-over'],
    [' ', 'demo'],
    ['Enter', 'demo-over'],
    ['r', 'playing'],
    ['ArrowLeft', 'playing'],
  ]) {
    assert.deepEqual(readGameKey(key, phase, running), {
      swallow: true,
      action: mapKeyToAction(key, phase),
    })
    // the key is still swallowed, so the page never scrolls under the board
    assert.deepEqual(readGameKey(key, phase, pending), { swallow: true })
  }

  // a text field keeps its keys, and an unmapped key is left alone
  assert.deepEqual(
    readGameKey('Enter', 'game-over', {
      textEntry: true,
      enabled: true,
      modalOpen: false,
    }),
    { swallow: false },
  )
  assert.deepEqual(readGameKey('x', 'playing', running), { swallow: false })
})

test('an open modal view keeps every game key', () => {
  const modalOpen = { textEntry: false, enabled: true, modalOpen: true }

  for (const [key, phase] of [
    ['Enter', 'game-over'],
    [' ', 'game-over'],
    [' ', 'demo'],
    ['Enter', 'demo-over'],
    ['7', 'game-over'],
    ['5', 'playing'],
    ['r', 'playing'],
    ['p', 'playing'],
    ['ArrowLeft', 'playing'],
    ['ArrowUp', 'paused'],
    ['+', 'game-over'],
  ]) {
    // the mapping alone would start, move, or retune the game from these phases
    assert.notEqual(mapKeyToAction(key, phase), undefined)
    // the modal keeps the key, so the page keeps its place and the game no action
    assert.deepEqual(readGameKey(key, phase, modalOpen), { swallow: false })
  }
})

test('a running player game disables the stored row actions', () => {
  assert.equal(scoreActionsDisabled('playing'), true)
  assert.equal(scoreActionsDisabled('paused'), true)
  assert.equal(scoreActionsDisabled('demo'), false)
  assert.equal(scoreActionsDisabled('demo-over'), false)
  assert.equal(scoreActionsDisabled('game-over'), false)
})

test('a compact human entry becomes one row', () => {
  const rows = decodeHighScoreList(
    { type: 'human', scores: [highScoreWireEntry()] },
    'human',
  )

  assert.equal(rows.length, 1)
  assert.equal(rows[0].sessionId, 'session-1')
  assert.equal(rows[0].name, 'Ada')
  assert.equal(rows[0].score, 1200)
  assert.equal(rows[0].achievedAt, UTC_DATE)
  assert.equal(rows[0].type, 'human')
})

test('a compact AI entry keeps its type', () => {
  const rows = decodeHighScoreList(
    {
      type: 'both',
      scores: [
        highScoreWireEntry({ name: 'Corner AI', score: 900, type: 'ai' }),
      ],
    },
    'both',
  )

  assert.equal(rows[0].type, 'ai')
})

/** One entry per core user type, so a new core type cannot break the decode. */
test('every core user type decodes in a list entry', () => {
  for (const type of USER_TYPES) {
    const rows = decodeHighScoreList(
      { type: 'both', scores: [highScoreWireEntry({ type })] },
      'both',
    )

    assert.equal(rows[0].type, type)
  }
})

test('a short entry fails the whole read', () => {
  assert.throws(
    () =>
      decodeHighScoreList(
        { type: 'human', scores: [highScoreWireEntry().slice(0, 4)] },
        'human',
      ),
    /five positions/,
  )
})

test('an unknown entry type fails the whole read', () => {
  assert.throws(
    () =>
      decodeHighScoreList(
        {
          type: 'human',
          scores: [highScoreWireEntry({ type: 'bot' })],
        },
        'human',
      ),
    /unknown user type/,
  )
})

test('an undecodable date fails the whole read', () => {
  assert.throws(
    () =>
      decodeHighScoreList(
        { type: 'human', scores: [['session-1', 'Ada', 1200, 'x', 'human']] },
        'human',
      ),
    /not a padded base64 value/,
  )
})

test('a body of another table set fails the read', () => {
  assert.throws(
    () => decodeHighScoreList({ type: 'both', scores: [] }, 'human'),
    /is not human/,
  )
})

test('a 200 answer gives the rows of its table set', async () => {
  const rows = await fetchHighScores(
    async () =>
      jsonResponse(200, {
        type: 'human',
        scores: [highScoreWireEntry()],
      }),
    '/v1/high-scores?type=human',
    'human',
  )

  assert.equal(rows.length, 1)
  assert.equal(rows[0].score, 1200)
})

test('a bad status fails the read', async () => {
  await assert.rejects(
    () =>
      fetchHighScores(
        async () => jsonResponse(400, { message: 'bad type' }),
        '/v1/high-scores?type=human',
        'human',
      ),
    /status 400/,
  )
})

test('a malformed body fails the read', async () => {
  await assert.rejects(
    () =>
      fetchHighScores(
        async () => jsonResponse(200, { type: 'human', scores: 'none' }),
        '/v1/high-scores?type=human',
        'human',
      ),
    /no scores array/,
  )
})

test('the game endpoint names the session and the table set', () => {
  assert.equal(
    gameHighScoreEndpoint('http://127.0.0.1:3100', 'session-1', 'human'),
    'http://127.0.0.1:3100/v1/high-scores/session-1/game?type=human',
  )
  assert.equal(
    gameHighScoreEndpoint('', 'a b', 'both'),
    '/v1/high-scores/a%20b/game?type=both',
  )
})

test('a good game read answers its game and rows', async () => {
  const read = await fetchGameHighScores(
    async () =>
      jsonResponse(200, {
        gameId: 'game-1',
        type: 'human',
        scores: [highScoreWireEntry()],
      }),
    '/v1/high-scores/session-1/game?type=human',
    'human',
  )

  assert.equal(read.gameId, 'game-1')
  assert.equal(read.rows.length, 1)
  assert.equal(read.rows[0].score, 1200)
})

test('a game read of another table set fails', async () => {
  await assert.rejects(
    () =>
      fetchGameHighScores(
        async () =>
          jsonResponse(200, {
            gameId: 'game-1',
            type: 'both',
            scores: [],
          }),
        '/v1/high-scores/session-1/game?type=human',
        'human',
      ),
    /is not human/,
  )
})

test('a game read without a game id fails', async () => {
  await assert.rejects(
    () =>
      fetchGameHighScores(
        async () => jsonResponse(200, { type: 'human', scores: [] }),
        '/v1/high-scores/session-1/game?type=human',
        'human',
      ),
    /no game id/,
  )
})

test('a game read above the row cap fails', async () => {
  const scores = Array.from(
    { length: GAME_HIGH_SCORE_ROW_COUNT + 1 },
    (_, index) => highScoreWireEntry({ sessionId: `session-${index}` }),
  )

  await assert.rejects(
    () =>
      fetchGameHighScores(
        async () => jsonResponse(200, { gameId: 'g', type: 'human', scores }),
        '/v1/high-scores/session-1/game?type=human',
        'human',
      ),
    /above the 20 row cap/,
  )
})

test('a bad game read status fails', async () => {
  await assert.rejects(
    () =>
      fetchGameHighScores(
        async () => jsonResponse(404, { message: 'missing' }),
        '/v1/high-scores/session-1/game?type=human',
        'human',
      ),
    /status 404/,
  )
})

test('one bad game entry fails the whole read', async () => {
  await assert.rejects(
    () =>
      fetchGameHighScores(
        async () =>
          jsonResponse(200, {
            gameId: 'g',
            type: 'human',
            scores: [highScoreWireEntry().slice(0, 4)],
          }),
        '/v1/high-scores/session-1/game?type=human',
        'human',
      ),
    /five positions/,
  )
})

test('the row class keeps the origin and the latest marker', () => {
  assert.equal(
    scoreRowClassName(highScoreRowFixture({ type: 'human' }), false, false),
    'scores__row--human',
  )
  assert.equal(
    scoreRowClassName(highScoreRowFixture({ type: 'ai' }), false, false),
    'scores__row--ai',
  )
  assert.equal(
    scoreRowClassName(highScoreRowFixture({ type: 'human' }), false, true),
    'scores__row--human scores__row--latest',
  )
  assert.equal(
    scoreRowClassName(highScoreRowFixture({ type: 'ai' }), true, true),
    'scores__row--current',
  )
})

test('the row name carries the AI prefix and the player suffix', () => {
  assert.equal(scoreRowName(highScoreRowFixture({ name: 'Ada' }), false), 'Ada')
  assert.equal(scoreRowName(highScoreRowFixture({ name: 'Ada', type: 'ai' }), false), 'AI: Ada')
  assert.equal(scoreRowName(highScoreRowFixture({ name: 'Ada' }), true), 'Ada (you)')
})

test('one load shows its message and the last stop hides it', () => {
  const stop = beginLoading('Loading game high scores…')

  assert.deepEqual(loadingSnapshot(), {
    isLoading: true,
    message: 'Loading game high scores…',
  })

  stop()
  assert.deepEqual(loadingSnapshot(), { isLoading: false, message: '' })
})

test('nested loads keep the first message', () => {
  const first = beginLoading('Loading game high scores…')
  const second = beginLoading('Loading high scores…')

  assert.deepEqual(loadingSnapshot(), {
    isLoading: true,
    message: 'Loading game high scores…',
  })

  first()
  assert.equal(loadingSnapshot().isLoading, true)
  second()
  assert.equal(loadingSnapshot().isLoading, false)
})

test('a repeated stop changes nothing', () => {
  const stop = beginLoading('Loading game high scores…')

  stop()
  stop()

  assert.deepEqual(loadingSnapshot(), { isLoading: false, message: '' })
})

test('one open reports the count and the top', () => {
  const handle = openModal()

  assert.deepEqual(modalSnapshot(), { modalCount: 1, topId: handle.id })
  assert.equal(hasOpenModal(), true)
  assert.equal(isTopModal(handle.id), true)

  handle.close()
  assert.deepEqual(modalSnapshot(), { modalCount: 0, topId: undefined })
  assert.equal(hasOpenModal(), false)
  assert.equal(isTopModal(handle.id), false)
})

test('the newest of two open views is the top', () => {
  const lower = openModal()
  const upper = openModal()

  assert.deepEqual(modalSnapshot(), { modalCount: 2, topId: upper.id })

  upper.close()
  assert.deepEqual(modalSnapshot(), { modalCount: 1, topId: lower.id })

  lower.close()
  assert.deepEqual(modalSnapshot(), { modalCount: 0, topId: undefined })
})

test('a lower close keeps the top view', () => {
  const lower = openModal()
  const upper = openModal()

  lower.close()

  assert.deepEqual(modalSnapshot(), { modalCount: 1, topId: upper.id })

  upper.close()
  assert.deepEqual(modalSnapshot(), { modalCount: 0, topId: undefined })
})

test('a repeated close changes nothing', () => {
  const handle = openModal()

  handle.close()
  handle.close()
  handle.close()

  assert.deepEqual(modalSnapshot(), { modalCount: 0, topId: undefined })
  assert.equal(hasOpenModal(), false)
})

test('a close of an unknown id changes nothing', () => {
  const handle = openModal()
  const first = modalSnapshot()

  closeModal(handle.id + 1000)

  assert.deepEqual(modalSnapshot(), first)

  handle.close()
  closeModal(handle.id)
  assert.deepEqual(modalSnapshot(), { modalCount: 0, topId: undefined })
})


test('the current-player row takes the rank its score earns', () => {
  const rows = [highScoreRowFixture({ sessionId: 'a', score: 900 }), highScoreRowFixture({ sessionId: 'b', score: 700 }), highScoreRowFixture({ sessionId: 'c', score: 300 })]

  const placed = withCurrentPlayerRow(rows, highScoreRowFixture({ sessionId: 'me', score: 500 }))

  assert.equal(placed.length, 4)
  assert.deepEqual(
    placed.map((entry) => entry.row.sessionId),
    ['a', 'b', 'me', 'c'],
  )
  assert.deepEqual(
    placed.map((entry) => entry.isCurrent),
    [false, false, true, false],
  )
})

test('a higher score puts the current-player row first', () => {
  const rows = [highScoreRowFixture({ sessionId: 'a', score: 900 }), highScoreRowFixture({ sessionId: 'b', score: 700 })]

  const placed = withCurrentPlayerRow(rows, highScoreRowFixture({ sessionId: 'me', score: 1200 }))

  assert.deepEqual(
    placed.map((entry) => entry.row.sessionId),
    ['me', 'a', 'b'],
  )
  assert.equal(placed[0].isCurrent, true)
})

test('a tie leaves the current-player row below the equal scores', () => {
  const rows = [highScoreRowFixture({ sessionId: 'a', score: 900 }), highScoreRowFixture({ sessionId: 'b', score: 700 })]

  const placed = withCurrentPlayerRow(rows, highScoreRowFixture({ sessionId: 'me', score: 900 }))

  assert.deepEqual(
    placed.map((entry) => entry.row.sessionId),
    ['a', 'me', 'b'],
  )
})

test('a lower score puts the current-player row last', () => {
  const rows = [highScoreRowFixture({ sessionId: 'a', score: 900 }), highScoreRowFixture({ sessionId: 'b', score: 700 }), highScoreRowFixture({ sessionId: 'c', score: 300 })]

  const placed = withCurrentPlayerRow(rows, highScoreRowFixture({ sessionId: 'me', score: 100 }))

  assert.deepEqual(
    placed.map((entry) => entry.row.sessionId),
    ['a', 'b', 'c', 'me'],
  )
  assert.equal(placed[3].isCurrent, true)
})

test('the current-player row alone fills an empty answer', () => {
  const placed = withCurrentPlayerRow([], highScoreRowFixture({ sessionId: 'me', score: 100 }))

  assert.equal(placed.length, 1)
  assert.equal(placed[0].isCurrent, true)
})

test('an answer row of the same session replaces the current row', () => {
  const rows = [highScoreRowFixture({ sessionId: 'a', score: 900 }), highScoreRowFixture({ sessionId: 'me', score: 700 })]

  const placed = withCurrentPlayerRow(rows, highScoreRowFixture({ sessionId: 'me', score: 500 }))

  assert.equal(placed.length, 2)
  assert.deepEqual(
    placed.map((entry) => entry.row.score),
    [900, 700],
  )
  assert.equal(placed[1].isCurrent, false)
})

test('no current row leaves the answer rows alone', () => {
  const rows = [highScoreRowFixture({ sessionId: 'a', score: 900 }), highScoreRowFixture({ sessionId: 'b', score: 700 })]

  const placed = withCurrentPlayerRow(rows, undefined)

  assert.equal(placed.length, 2)
  assert.equal(
    placed.every((entry) => entry.isCurrent === false),
    true,
  )
  assert.deepEqual(
    placed.map((entry) => entry.row.sessionId),
    ['a', 'b'],
  )
})

test('the current-player row lives only while a game runs', () => {
  assert.equal(showsCurrentPlayerRow('playing'), true)
  assert.equal(showsCurrentPlayerRow('paused'), true)
  assert.equal(showsCurrentPlayerRow('game-over'), false)
  assert.equal(showsCurrentPlayerRow('demo'), false)
  assert.equal(showsCurrentPlayerRow('demo-over'), false)
})

/** One game as the import body builder reads it. */
function importGame(pieceIds = [0, 0, 1]) {
  return {
    id: 'game-1',
    name: '',
    board: { ...DEFAULT_BOARD_SIZE, cells: [] },
    availablePieceIds: [0, 1],
    pieceIds,
  }
}

function playerReducer() {
  return gameReducerFor([0])
}

test('the player log follows the played moves', () => {
  const deps = createDeps([3])
  const reducer = createGameReducer(deps)
  const state = play(
    reducer,
    createInitialState(deps, 'playing'),
    { type: 'move', direction: 'left' },
    { type: 'rotate' },
    { type: 'drop' },
  )

  assert.equal(state.playerLog.pieces.length, 1)
  assert.equal(state.playerLog.pieces[0].pieceId, 3)
  assert.equal(state.playerLog.pieces[0].actions, 'LAH')
  assert.equal(state.playerLog.openingLevel, DEFAULT_SETTINGS.startingLevel)
})

test('a gravity step is recorded as a tick', () => {
  const reducer = playerReducer()
  const state = play(reducer, gameState('playing', [0]), { type: 'tick' })

  assert.equal(state.playerLog.pieces[0].actions, 'T')
})

test('a blocked move adds no entry', () => {
  const reducer = playerReducer()
  let state = gameState('playing', [0])
  for (let step = 0; step < 12; step += 1) {
    state = reducer(state, { type: 'move', direction: 'left' })
  }
  const blocked = reducer(state, { type: 'move', direction: 'left' })

  assert.equal(blocked.playerLog.pieces[0].actions, state.playerLog.pieces[0].actions)
})

test('a restart clears the player log', () => {
  const reducer = playerReducer()
  let state = gameState('playing', [0])
  state = reducer(state, { type: 'drop' })
  assert.equal(state.playerLog.pieces.length, 1)

  const restarted = reducer(state, { type: 'restart' })

  assert.equal(restarted.playerLog.pieces.length, 0)
})

test('the demo records nothing in the player log', () => {
  const reducer = playerReducer()
  const state = play(
    reducer,
    gameState('demo', [0]),
    { type: 'tick' },
    { type: 'drop' },
    { type: 'demoTick', boardId: MAIN_BOARD_ID },
  )

  assert.equal(state.playerLog.pieces.length, 0)
})

test('the import body carries the log and the piece ids and no name', () => {
  const body = buildSessionImportBody(importGame([0, 1, 0]), {
    openingLevel: 3,
    pieces: [{ pieceId: 1, actions: 'LCT' }],
  })

  assert.deepEqual(body, {
    openingLevel: 3,
    pieceIds: [0, 1, 0],
    pieces: ['LCT'],
  })
  assert.equal('name' in body, false)
})

test('the import endpoint follows the configured origin', () => {
  assert.equal(
    sessionImportEndpoint('http://127.0.0.1:3100'),
    'http://127.0.0.1:3100/v1/session-imports',
  )
  assert.equal(sessionImportEndpoint(''), '/v1/session-imports')
})

test('one import sends the body, the token, and reads its answer', async () => {
  const body = buildSessionImportBody(importGame(), {
    openingLevel: 1,
    pieces: [{ pieceId: 0, actions: 'H' }],
  })
  const { calls, fetch: fetchStub } = collectingFetch(
    jsonResponse(201, {
      sessionId: 'session-1',
      score: 60,
      clearedLines: 0,
      blocks: 1,
    }),
  )
  const answer = await importSession(
    fetchStub,
    '/v1/session-imports',
    body,
    'ptx_token',
  )

  assert.equal(answer.score, 60)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.keepalive, true)
  assert.equal(calls[0].init.headers.authorization, 'Bearer ptx_token')
  assert.deepEqual(JSON.parse(calls[0].init.body), body)
})

test('a failed import rejects with its status', async () => {
  await assert.rejects(
    () =>
      importSession(
        async () => jsonResponse(500, { message: 'no' }),
        '/v1/session-imports',
        { openingLevel: 1, pieceIds: [0, 1], pieces: ['H'] },
        'ptx_token',
      ),
    (error) => error instanceof SessionImportFailure && error.status === 500,
  )

  await assert.rejects(
    () =>
      importSession(
        async () => jsonResponse(401, { message: 'no' }),
        '/v1/session-imports',
        { openingLevel: 1, pieceIds: [0, 1], pieces: ['H'] },
        'ptx_token',
      ),
    (error) => error instanceof SessionImportFailure && error.status === 401,
  )
})

test('the auth endpoints follow the configured origin', () => {
  const origin = 'http://127.0.0.1:3100/'
  assert.equal(authRegisterEndpoint(origin), 'http://127.0.0.1:3100/v1/auth/register')
  assert.equal(authLoginEndpoint(origin), 'http://127.0.0.1:3100/v1/auth/login')
  assert.equal(authLogoutEndpoint(origin), 'http://127.0.0.1:3100/v1/auth/logout')
  assert.equal(authSessionEndpoint(origin), 'http://127.0.0.1:3100/v1/auth/session')
  assert.equal(authSessionEndpoint(''), '/v1/auth/session')
})

/** Builds one in-memory storage of the kind `localStorage` provides. */
function createTokenStorage(initial) {
  const values = new Map(initial === undefined ? [] : [[AUTH_TOKEN_STORAGE_KEY, initial]])

  return {
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
    },
    removeItem(key) {
      values.delete(key)
    },
    size() {
      return values.size
    },
  }
}

const SAMPLE_TOKEN = `ptx_${'a'.repeat(43)}`

test('a stored token survives a read and a logout clears it', () => {
  const storage = createTokenStorage()
  assert.equal(readStoredToken(storage), undefined)

  storeToken(storage, SAMPLE_TOKEN)
  assert.equal(readStoredToken(storage), SAMPLE_TOKEN)

  storeToken(storage, 'not-a-token')
  assert.equal(readStoredToken(storage), undefined)

  storeToken(storage, SAMPLE_TOKEN)
  clearStoredToken(storage)
  assert.equal(readStoredToken(storage), undefined)
  assert.equal(storage.size(), 0)
})

test('a page without browser storage holds no token', () => {
  assert.equal(browserTokenStorage(), undefined)
  assert.equal(readStoredToken(undefined), undefined)
  assert.doesNotThrow(() => storeToken(undefined, SAMPLE_TOKEN))
  assert.doesNotThrow(() => clearStoredToken(undefined))
})

test('the settings cache keeps one snapshot per user', () => {
  const storage = createTokenStorage()
  const adaSnapshot = {
    settings: {
      game: {
        rotateDirection: 'clockwise',
        demoEngines: ['gemini-4-argon-high', 'kimi-k3-1-pro-max'],
      },
    },
    updated: '2026-12-08T10:00:00.000Z',
  }
  const bobSnapshot = {
    settings: { game: { showNextPiece: true } },
    updated: null,
  }

  writeCachedUserSettings(storage, 'ada', adaSnapshot)
  writeCachedUserSettings(storage, 'bob', bobSnapshot)

  assert.equal(settingsCacheKey('ada'), 'pentix.settings.ada')
  assert.deepEqual(readCachedUserSettings(storage, 'ada'), adaSnapshot)
  assert.deepEqual(readCachedUserSettings(storage, 'bob'), bobSnapshot)
  assert.equal(readCachedUserSettings(storage, 'guest'), undefined)
})

test('a cached rail selection survives a settings fallback', () => {
  const storage = createTokenStorage()
  writeCachedUserSettings(storage, 'ada', {
    settings: {
      game: { demoEngines: ['gemini-4-argon-high', 'kimi-k3-1-pro-max'] },
    },
    updated: null,
  })

  const cached = readCachedUserSettings(storage, 'ada')
  assert.deepEqual(
    gameSettingsFromUserSettings(cached.settings).demoEngineIds,
    ['gemini-4-argon-high', 'kimi-k3-1-pro-max'],
  )
})

test('a malformed or older settings cache entry is ignored', () => {
  const storage = createTokenStorage()
  const key = settingsCacheKey('ada')

  for (const value of [
    'not-json',
    JSON.stringify({ version: 2, settings: {}, updated: null }),
    JSON.stringify({ version: 1, settings: [], updated: null }),
    JSON.stringify({ version: 1, settings: {}, updated: '2026-12-08T10:00:00' }),
    JSON.stringify({
      version: 1,
      settings: { game: { startingLevel: '9' } },
      updated: null,
    }),
    JSON.stringify({
      version: 1,
      settings: { game: { softDrop: true } },
      updated: null,
    }),
    JSON.stringify({
      version: 1,
      settings: { game: { rotateDirection: 'sideways' } },
      updated: null,
    }),
    JSON.stringify({
      version: 1,
      settings: { highScores: { showAi: 'yes' } },
      updated: null,
    }),
    JSON.stringify({
      version: 1,
      settings: { game: { demoEngines: 'gemini-4-argon-high' } },
      updated: null,
    }),
    JSON.stringify({
      version: 1,
      settings: { game: { demoEngines: [''] } },
      updated: null,
    }),
    JSON.stringify({
      version: 1,
      settings: {
        game: { demoEngines: ['gemini-4-argon-high', 'gemini-4-argon-high'] },
      },
      updated: null,
    }),
    JSON.stringify({
      version: 1,
      settings: {
        game: {
          demoEngines: Array.from({ length: 13 }, () => 'gemini-4-argon-high'),
        },
      },
      updated: null,
    }),
    JSON.stringify({ version: 1, settings: { other: true }, updated: null }),
  ]) {
    storage.setItem(key, value)
    assert.equal(readCachedUserSettings(storage, 'ada'), undefined)
  }
})

test('a missing or throwing settings storage keeps the game playable', () => {
  assert.equal(readCachedUserSettings(undefined, 'ada'), undefined)
  assert.doesNotThrow(() =>
    writeCachedUserSettings(undefined, 'ada', { settings: {}, updated: null }),
  )

  const throwing = {
    getItem() {
      throw new Error('blocked')
    },
    setItem() {
      throw new Error('full')
    },
    removeItem() {
      throw new Error('blocked')
    },
  }
  assert.equal(readCachedUserSettings(throwing, 'ada'), undefined)
  assert.doesNotThrow(() =>
    writeCachedUserSettings(throwing, 'ada', { settings: {}, updated: null }),
  )
})

test('the stored profile belongs to its token only', async () => {
  const storage = createTokenStorage()
  const user = { id: 'user-1', name: 'Ada', type: 'human', isAdmin: false }
  const expiresAt = '2030-01-01T00:00:00.000Z'

  await storeAuthUser(storage, SAMPLE_TOKEN, user, expiresAt)
  assert.deepEqual(await readStoredAuthUser(storage, SAMPLE_TOKEN, 0), user)
  assert.equal(
    await readStoredAuthUser(storage, `ptx_${'b'.repeat(43)}`, 0),
    undefined,
  )

  const stored = JSON.parse(storage.getItem(AUTH_PROFILE_STORAGE_KEY))
  assert.equal(stored.token, undefined)
  assert.equal(typeof stored.fingerprint, 'string')

  storage.setItem(
    AUTH_PROFILE_STORAGE_KEY,
    JSON.stringify({ ...stored, user: { id: 'user-1' } }),
  )
  assert.equal(
    await readStoredAuthUser(storage, SAMPLE_TOKEN, 0),
    undefined,
  )

  await storeAuthUser(storage, SAMPLE_TOKEN, user, expiresAt)
  assert.equal(
    await readStoredAuthUser(storage, SAMPLE_TOKEN, Number.MAX_SAFE_INTEGER),
    undefined,
  )

  clearStoredAuthUser(storage)
  assert.equal(
    await readStoredAuthUser(storage, SAMPLE_TOKEN, 0),
    undefined,
  )
})

test('the stored profile carries the admin flag with a false default', async () => {
  const storage = createTokenStorage()
  const expiresAt = '2030-01-01T00:00:00.000Z'
  const admin = { id: 'user-1', name: 'Ada', type: 'human', isAdmin: true }

  await storeAuthUser(storage, SAMPLE_TOKEN, admin, expiresAt)
  assert.deepEqual(await readStoredAuthUser(storage, SAMPLE_TOKEN, 0), admin)

  const stored = JSON.parse(storage.getItem(AUTH_PROFILE_STORAGE_KEY))
  storage.setItem(
    AUTH_PROFILE_STORAGE_KEY,
    JSON.stringify({
      ...stored,
      user: { id: 'user-1', name: 'Ada', type: 'human' },
    }),
  )
  assert.deepEqual(await readStoredAuthUser(storage, SAMPLE_TOKEN, 0), {
    id: 'user-1',
    name: 'Ada',
    type: 'human',
    isAdmin: false,
  })

  storage.setItem(
    AUTH_PROFILE_STORAGE_KEY,
    JSON.stringify({
      ...stored,
      user: { id: 'user-1', name: 'Ada', type: 'human', isAdmin: 'yes' },
    }),
  )
  assert.equal(
    await readStoredAuthUser(storage, SAMPLE_TOKEN, 0),
    undefined,
  )
})

test('register sends the credential body and answers the session', async () => {
  const { calls, fetch: fetchStub } = collectingFetch(
    jsonResponse(201, {
      token: SAMPLE_TOKEN,
      expiresAt: '2028-11-30T10:00:00.000Z',
      user: { id: 'user-1', name: 'Ada', type: 'human' },
    }),
  )
  const result = await submitCredentials(
    fetchStub,
    '/v1/auth/register',
    'Ada',
    'correct horse',
  )

  assert.equal(result.ok, true)
  assert.equal(result.value.user.name, 'Ada')
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    name: 'Ada',
    password: 'correct horse',
  })
  assert.equal(calls[0].init.method, 'POST')
})

test('a refused register answers the server message', async () => {
  const result = await submitCredentials(
    async () => jsonResponse(409, { message: 'User with name "Ada" already exists.' }),
    '/v1/auth/register',
    'ada',
    'correct horse',
  )

  assert.equal(result.ok, false)
  assert.equal(result.status, 409)
  assert.match(result.message, /already exists/)

  const unreachable = await submitCredentials(
    async () => {
      throw new Error('offline')
    },
    '/v1/auth/register',
    'Ada',
    'correct horse',
  )
  assert.equal(unreachable.ok, false)
  assert.equal(unreachable.status, 0)
})

test('login and the session read carry the bearer header', async () => {
  const { calls: loginCalls, fetch: loginFetch } = collectingFetch(
    jsonResponse(200, {
      token: SAMPLE_TOKEN,
      expiresAt: '2028-11-30T10:00:00.000Z',
      user: { id: 'user-1', name: 'Ada', type: 'human' },
    }),
  )
  const login = await submitCredentials(
    loginFetch,
    '/v1/auth/login',
    'Ada',
    'correct horse',
  )
  assert.equal(login.ok, true)
  assert.equal(loginCalls[0].init.headers.authorization, undefined)

  const { calls: sessionCalls, fetch: sessionFetch } = collectingFetch(
    jsonResponse(200, {
      expiresAt: '2028-11-30T10:00:00.000Z',
      user: { id: 'user-1', name: 'Ada', type: 'human' },
    }),
  )
  const session = await readAuthSession(
    sessionFetch,
    '/v1/auth/session',
    SAMPLE_TOKEN,
  )
  assert.equal(session.ok, true)
  assert.equal(session.value.user.name, 'Ada')
  assert.equal(sessionCalls[0].init.headers.authorization, `Bearer ${SAMPLE_TOKEN}`)

  const rejected = await readAuthSession(
    async () => jsonResponse(401, { message: 'Authentication is required.' }),
    '/v1/auth/session',
    SAMPLE_TOKEN,
  )
  assert.equal(rejected.ok, false)
  assert.equal(rejected.status, 401)
})

test('logout answers whether the server accepted the token', async () => {
  const { calls, fetch: fetchStub } = collectingFetch(jsonResponse(204))
  const accepted = await revokeAuthSession(
    fetchStub,
    '/v1/auth/logout',
    SAMPLE_TOKEN,
  )
  assert.equal(accepted, true)
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.headers.authorization, `Bearer ${SAMPLE_TOKEN}`)

  const offline = await revokeAuthSession(
    async () => {
      throw new Error('offline')
    },
    '/v1/auth/logout',
    SAMPLE_TOKEN,
  )
  assert.equal(offline, false)
})

test('a text field keeps the game keys', () => {
  assert.equal(isTextEntryTarget('INPUT', false), true)
  assert.equal(isTextEntryTarget('input', false), true)
  assert.equal(isTextEntryTarget('TEXTAREA', false), true)
  assert.equal(isTextEntryTarget('SELECT', false), true)
  assert.equal(isTextEntryTarget('DIV', true), true)
  assert.equal(isTextEntryTarget('DIV', false), false)
  assert.equal(isTextEntryTarget('BODY', false), false)

  // A digit, a letter, and Enter all carry a game action, so the field guard is
  // what keeps them inside the field.
  assert.deepEqual(mapKeyToAction('5', 'demo'), {
    type: 'setStartingLevel',
    level: 5,
  })
  assert.deepEqual(mapKeyToAction('p', 'playing'), { type: 'togglePause' })
  assert.deepEqual(mapKeyToAction('Enter', 'game-over'), { type: 'start' })
})

test('the register form asks for the password twice', () => {
  assert.equal(
    authFormProblem('register', {
      name: 'Ada',
      password: 'correct horse',
      confirmation: 'correct horse',
    }),
    undefined,
  )

  assert.equal(
    authFormProblem('register', {
      name: 'Ada',
      password: 'correct horse',
      confirmation: 'correct hors',
    }),
    'mismatch',
  )
  assert.equal(PASSWORD_MISMATCH_MESSAGE, 'Passwords do not match.')

  assert.equal(
    authFormProblem('register', {
      name: 'Ada',
      password: 'correct horse',
      confirmation: '',
    }),
    'empty',
  )
  assert.equal(
    authFormProblem('login', {
      name: 'Ada',
      password: 'correct horse',
      confirmation: '',
    }),
    undefined,
  )
  assert.equal(
    authFormProblem('login', { name: '  ', password: 'x', confirmation: '' }),
    'empty',
  )
})

test('the credential fields carry stable password-manager metadata', () => {
  assert.deepEqual(AUTH_FIELD_METADATA.name, {
    id: 'auth-name',
    name: 'username',
    autoComplete: 'username',
  })
  assert.equal(AUTH_FIELD_METADATA.password.id, 'auth-password')
  assert.equal(AUTH_FIELD_METADATA.password.name, 'password')
  assert.equal(passwordAutoComplete('login'), 'current-password')
  assert.equal(passwordAutoComplete('register'), 'new-password')

  assert.equal(
    AUTH_FIELD_METADATA.confirmation.id,
    'auth-password-confirmation',
  )
  assert.equal(
    AUTH_FIELD_METADATA.confirmation.name,
    'passwordConfirmation',
  )
  assert.equal(AUTH_FIELD_METADATA.confirmation.autoComplete, 'off')
  assert.deepEqual(AUTH_FIELD_METADATA.confirmation.ignoreAttributes, {
    'data-1p-ignore': 'true',
    'data-bwignore': 'true',
    'data-lpignore': 'true',
    'data-protonpass-ignore': 'true',
  })
})

test('a long answer keeps every row', () => {
  const entries = Array.from({ length: 12 }, (_, index) =>
    highScoreWireEntry({ sessionId: `session-${index}`, score: 1200 - index }),
  )

  const rows = decodeHighScoreList({ type: 'human', scores: entries }, 'human')

  assert.equal(rows.length, 12)
  assert.equal(rows[0].sessionId, 'session-0')
  assert.equal(rows[11].sessionId, 'session-11')
})

test('the shared action dispatcher applies one demo step', () => {
  const deps = createDeps([0])
  const reducer = createGameReducer(deps)
  const state = createInitialState(deps, 'demo')
  const before = state.session

  const dropped = reducer(state, demoActionStep(state, 'H'))

  assert.ok(
    dropped.session.activePiece.origin.row > before.activePiece.origin.row,
  )
  assert.equal(dropped.session.nextPieceIndex, before.nextPieceIndex)
})

test('the user settings endpoint targets the requested user', () => {
  assert.equal(
    userSettingsEndpoint('', '018f0f3a-4a3f-7000-8000-000000000000'),
    '/v1/users/018f0f3a-4a3f-7000-8000-000000000000/settings',
  )
  assert.equal(
    userSettingsEndpoint('http://127.0.0.1:3100/', 'a b'),
    'http://127.0.0.1:3100/v1/users/a%20b/settings',
  )
})

test('a settings read sends the bearer token and returns the document', async () => {
  const stub = collectingFetch(
    jsonResponse(200, {
      settings: { highScores: { showAi: true }, game: { startingLevel: 3 } },
      updated: '2026-12-08T10:00:00.000Z',
    }),
  )

  const result = await readUserSettings(
    stub.fetch,
    '/v1/users/user-1/settings',
    'ptx_abcdef',
  )

  assert.equal(stub.calls.length, 1)
  assert.equal(stub.calls[0].endpoint, '/v1/users/user-1/settings')
  assert.equal(
    stub.calls[0].init.headers.authorization,
    'Bearer ptx_abcdef',
  )
  assert.equal(result.ok, true)
  assert.deepEqual(result.value, {
    settings: {
      highScores: { showAi: true },
      game: { startingLevel: 3 },
    },
    updated: '2026-12-08T10:00:00.000Z',
  })
})

test('a settings replace sends the full document as a PUT', async () => {
  const document = {
    highScores: { showAi: false },
    game: {
      rotateDirection: 'clockwise',
      startingLevel: 4,
      showNextPiece: true,
    },
  }
  const stub = collectingFetch(
    jsonResponse(200, {
      settings: document,
      updated: '2026-12-08T10:00:00.000Z',
    }),
  )

  const result = await writeUserSettings(
    stub.fetch,
    '/v1/users/user-1/settings',
    'ptx_abcdef',
    document,
  )

  assert.equal(stub.calls.length, 1)
  assert.equal(stub.calls[0].init.method, 'PUT')
  assert.equal(
    stub.calls[0].init.headers['content-type'],
    'application/json',
  )
  assert.equal(
    stub.calls[0].init.headers.authorization,
    'Bearer ptx_abcdef',
  )
  assert.deepEqual(JSON.parse(stub.calls[0].init.body), { settings: document })
  assert.equal(result.ok, true)
  assert.deepEqual(result.value, {
    settings: document,
    updated: '2026-12-08T10:00:00.000Z',
  })
})

test('a settings failure keeps the server message', async () => {
  const denied = await readUserSettings(
    collectingFetch(
      jsonResponse(401, { message: 'Authentication is required.' }),
    ).fetch,
    '/v1/users/user-1/settings',
    'ptx_abcdef',
  )
  assert.equal(denied.ok, false)
  assert.equal(denied.status, 401)
  assert.equal(denied.message, 'Authentication is required.')

  const unreachable = await readUserSettings(
    async () => {
      throw new Error('offline')
    },
    '/v1/users/user-1/settings',
    'ptx_abcdef',
  )
  assert.equal(unreachable.ok, false)
  assert.equal(unreachable.status, 0)
  assert.match(unreachable.message, /could not be reached/)
})

test('a settings answer outside the snapshot shape fails the call', async () => {
  for (const body of [
    { settings: [], updated: null },
    { settings: {}, updated: '2026-12-08T10:00:00' },
    { settings: {} },
  ]) {
    const result = await readUserSettings(
      collectingFetch(jsonResponse(200, body)).fetch,
      '/v1/users/user-1/settings',
      'ptx_abcdef',
    )

    assert.equal(result.ok, false)
    assert.match(result.message, /invalid settings document/)
  }
})

test('the cache answers only an unavailable server', () => {
  const cached = {
    settings: { game: { startingLevel: 3 } },
    updated: '2026-12-08T10:00:00.000Z',
  }

  assert.equal(isUnavailableStatus(0), true)
  assert.equal(isUnavailableStatus(500), true)
  assert.equal(isUnavailableStatus(503), true)
  assert.equal(isUnavailableStatus(400), false)
  assert.equal(isUnavailableStatus(401), false)
  assert.equal(isUnavailableStatus(403), false)
  assert.equal(isUnavailableStatus(429), false)

  assert.deepEqual(
    cachedSettingsFallback(
      { ok: false, status: 0, message: 'offline' },
      cached,
    ),
    cached,
  )
  assert.deepEqual(
    cachedSettingsFallback(
      { ok: false, status: 500, message: 'server error' },
      cached,
    ),
    cached,
  )
  assert.equal(
    cachedSettingsFallback(
      { ok: false, status: 403, message: 'forbidden' },
      cached,
    ),
    undefined,
  )
  assert.equal(
    cachedSettingsFallback(
      { ok: false, status: 500, message: 'server error' },
      undefined,
    ),
    undefined,
  )
})

test('a stored settings document merges over the defaults', () => {
  assert.deepEqual(gameSettingsFromUserSettings({}), DEFAULT_SETTINGS)
  assert.equal(showAiScoresFromUserSettings({}), false)

  assert.deepEqual(
    gameSettingsFromUserSettings({
      highScores: { showAi: true },
      game: { rotateDirection: 'clockwise', startingLevel: 3 },
    }),
    {
      rotateDirection: 'clockwise',
      showNextPiece: DEFAULT_SETTINGS.showNextPiece,
      startingLevel: 3,
      demoEngineIds: DEFAULT_SETTINGS.demoEngineIds,
    },
  )
  assert.equal(
    showAiScoresFromUserSettings({ highScores: { showAi: true } }),
    true,
  )
  assert.equal(DEFAULT_SETTINGS.startingLevel, 9)
  assert.equal(
    DEFAULT_SETTINGS.rotateDirection,
    DEFAULT_USER_SETTINGS.game.rotateDirection,
  )
})

test('the full settings document carries every screen value', () => {
  assert.deepEqual(
    userSettingsFromGameSettings(
      {
        rotateDirection: 'clockwise',
        startingLevel: 4,
        showNextPiece: true,
        demoEngineIds: DEFAULT_SETTINGS.demoEngineIds,
      },
      true,
    ),
    {
      highScores: { showAi: true },
      game: {
        rotateDirection: 'clockwise',
        startingLevel: 4,
        showNextPiece: true,
        demoEngines: DEFAULT_SETTINGS.demoEngineIds,
      },
    },
  )
})

test('applying stored settings changes no running session', () => {
  const state = gameState('playing')
  const settings = {
    rotateDirection: 'clockwise',
    startingLevel: 3,
    showNextPiece: true,
    demoEngineIds: DEFAULT_SETTINGS.demoEngineIds,
  }
  const next = gameReducerFor()(state, { type: 'applySettings', settings })

  assert.deepEqual(next.settings, settings)
  assert.equal(next.session, state.session)
  assert.equal(next.phase, state.phase)
  assert.equal(next.demoBoards, state.demoBoards)
})

test('a hydrated settings object keeps its identity for the save gate', () => {
  const state = gameState('playing')
  const settings = gameSettingsFromUserSettings({
    game: { demoEngines: ['gemini-4-argon-high', 'kimi-k3-1-pro-max'] },
  })
  const next = gameReducerFor()(state, { type: 'applySettings', settings })

  assert.equal(next.settings, settings)
  assert.deepEqual(
    settingsSaveDecision(next.settings, false, {
      settings,
      showAi: false,
    }),
    { wait: true, saveAfterHydration: false },
  )
})

test('a stored rail selection overrides the default and drops unknown ids', () => {
  const settings = gameSettingsFromUserSettings({
    game: {
      demoEngines: [
        'gemini-4-argon-high',
        'missing-engine',
        'gemini-4-argon-high',
        'delphi5',
      ],
    },
  })

  assert.deepEqual(settings.demoEngineIds, ['gemini-4-argon-high', 'delphi5'])
})

test('the chooser keeps checked engines in selected order and stops at twelve', () => {
  const engines = availableEngines()
  const displayOrder = engines.map((engine) => engine.id)

  assert.equal(engines.some((engine) => engine.provider === 'Google'), true)
  assert.deepEqual(displayOrder, [
    'delphi5',
    'claude-opus-5-5-extra',
    'claude-sonnet-5-5-extra',
    'deepseek-v4-flash-1107-max',
    'deepseek-v4-pro-max',
    'glm-5-3-flash-extra',
    'minimax-m3-1-flash-extra',
    'chat-gpt-6-luna-extra-high',
    'gemini-4-argon-high',
    'glm-5-3-max',
    'kimi-k3-1-pro-max',
    'mimo-v2-6-pro-max',
    'minimax-m4-xhigh',
    'qwen-4-max-xhigh',
  ])

  let selected = []
  for (const engineId of displayOrder) {
    selected = toggleEngineSelection(selected, engineId)
  }
  assert.equal(selected.length, MAX_SELECTED_DEMO_ENGINE_COUNT)
  assert.deepEqual(selected, displayOrder.slice(0, MAX_SELECTED_DEMO_ENGINE_COUNT))

  assert.deepEqual(
    toggleEngineSelection(selected, displayOrder[4]),
    displayOrder
      .slice(0, MAX_SELECTED_DEMO_ENGINE_COUNT)
      .filter((id) => id !== displayOrder[4]),
  )

  const storedOrder = ['qwen-4-max-xhigh', 'gemini-4-argon-high']
  assert.deepEqual(
    toggleEngineSelection(storedOrder, 'kimi-k3-1-pro-max'),
    ['qwen-4-max-xhigh', 'gemini-4-argon-high', 'kimi-k3-1-pro-max'],
  )
})

test('the rail grid follows the selected board count', () => {
  assert.equal(demoRailColumnCount(0), 4)
  assert.equal(demoRailColumnCount(1), 1)
  assert.equal(demoRailColumnCount(2), 2)
  assert.equal(demoRailColumnCount(3), 2)
  assert.equal(demoRailColumnCount(4), 2)
  assert.equal(demoRailColumnCount(5), 3)
  assert.equal(demoRailColumnCount(6), 3)
  assert.equal(demoRailColumnCount(7), 3)
  assert.equal(demoRailColumnCount(9), 3)
  assert.equal(demoRailColumnCount(10), 4)
  assert.equal(demoRailColumnCount(12), 4)
  assert.equal(demoRailColumnCount(13), 4)
  assert.equal(demoRailRowCount(0), 1)
  assert.equal(demoRailRowCount(1), 1)
  assert.equal(demoRailRowCount(2), 1)
  assert.equal(demoRailRowCount(3), 2)
  assert.equal(demoRailRowCount(4), 2)
  assert.equal(demoRailRowCount(6), 2)
  assert.equal(demoRailRowCount(7), 3)
  assert.equal(demoRailRowCount(9), 3)
  assert.equal(demoRailRowCount(10), 3)
  assert.equal(demoRailRowCount(12), 3)
})

test('the pause overlay shows Resume and gates the board on isAdmin', () => {
  const overlaySource = readFileSync(
    new URL(
      '../apps/pentix-web/src/games/pentix/PauseOverlay.tsx',
      import.meta.url,
    ),
    'utf8',
  )
  const gameSource = readFileSync(
    new URL('../apps/pentix-web/src/games/pentix/Game.tsx', import.meta.url),
    'utf8',
  )
  const appSource = readFileSync(
    new URL('../apps/pentix-web/src/App.tsx', import.meta.url),
    'utf8',
  )

  assert.match(
    overlaySource,
    /phase === 'demo-paused' \? 'Demo paused' : 'Paused'/,
  )
  assert.match(overlaySource, /title="Resume \(Space\)"/)
  assert.match(overlaySource, /Space resumes · Ctrl pauses/)
  assert.match(overlaySource, /\{isAdmin \?/)
  assert.match(overlaySource, /<BoardView session=\{boardSession\} compact \/>/)
  assert.match(gameSource, /isPausePhase\(phase\)/)
  assert.match(gameSource, /isAdmin=\{isAdmin\}/)
  assert.match(appSource, /isAdmin=\{auth\.state\.user\?\.isAdmin === true\}/)
})

test('the engine chooser is wired to the rail and the settings document', () => {
  const dialogSource = readFileSync(
    new URL(
      '../apps/pentix-web/src/games/pentix/SelectDemoEnginesDialog.tsx',
      import.meta.url,
    ),
    'utf8',
  )
  const panelSource = readFileSync(
    new URL(
      '../apps/pentix-web/src/games/pentix/RightPanel.tsx',
      import.meta.url,
    ),
    'utf8',
  )
  const gameSource = readFileSync(
    new URL('../apps/pentix-web/src/games/pentix/Game.tsx', import.meta.url),
    'utf8',
  )

  assert.match(dialogSource, /availableEngines/)
  assert.match(dialogSource, /MAX_SELECTED_DEMO_ENGINE_COUNT/)
  assert.match(dialogSource, /title=\{engine\.description\}/)
  assert.match(dialogSource, /aria-label=\{`About \$\{engine\.name\}/)
  assert.match(dialogSource, /aria-description=\{engine\.description\}/)
  assert.match(dialogSource, /engine-choice__scroll/)
  assert.doesNotMatch(dialogSource, /engine\.provider/)
  assert.doesNotMatch(dialogSource, /Slot \{slot\}/)
  assert.match(panelSource, /onOpenEngines/)
  assert.match(panelSource, /Engines/)
  assert.match(panelSource, /demoRailColumnCount/)
  assert.match(panelSource, /demoRailRowCount/)
  assert.match(panelSource, /data-column-count=\{columnCount\}/)
  assert.match(panelSource, /data-row-count=\{rowCount\}/)
  assert.match(gameSource, /type: 'setDemoEngines'/)
  assert.match(gameSource, /settings\.demoEngineIds/)
})

test('the settings hook reads per identity and saves only when ready', () => {
  const source = readFileSync(
    new URL(
      '../apps/pentix-web/src/games/pentix/useUserSettings.ts',
      import.meta.url,
    ),
    'utf8',
  )

  assert.match(source, /newestReadId/)
  assert.match(source, /state !== 'ready'/)
  assert.match(source, /onAuthRejected\(\)/)
  assert.match(source, /readCachedUserSettings/)
  assert.match(source, /writeCachedUserSettings/)
  assert.match(source, /cachedSettingsFallback/)
  assert.match(source, /newestSnapshot/)
  assert.match(source, /loaded from cache/)
})

test('the auth restore keeps a matching profile for an offline start', () => {
  const source = readFileSync(
    new URL('../apps/pentix-web/src/auth/useAuth.ts', import.meta.url),
    'utf8',
  )

  assert.match(source, /readStoredAuthUser/)
  assert.match(source, /storeAuthUser/)
  assert.match(source, /clearStoredAuthUser/)
  assert.match(source, /restored from cache/)
})

test('the game skips the save of the values that hydration applied', () => {
  const source = readFileSync(
    new URL('../apps/pentix-web/src/games/pentix/Game.tsx', import.meta.url),
    'utf8',
  )

  assert.match(source, /useUserSettings\(/)
  assert.match(source, /snapshot\?\.settings/)
  assert.match(source, /pendingHydration/)
  assert.match(source, /scores\.read\(nextShowAi\)/)
  assert.match(source, /savePlayerSettings\(/)
})

test('the stored starting level applies to the next started session', () => {
  const reducer = gameReducerFor()
  const hydrated = reducer(gameState('demo'), {
    type: 'applySettings',
    settings: settings({ startingLevel: 3 }),
  })
  const started = reducer(hydrated, { type: 'start' })

  assert.equal(started.phase, 'playing')
  assert.equal(started.session.statistics.level, 3)
})

test('a pending hydration waits for the applied settings render', () => {
  const hydratedSettings = settings({ startingLevel: 4 })
  const pending = { settings: hydratedSettings, showAi: false }

  const beforeApply = settingsSaveDecision(
    settings({ startingLevel: 7 }),
    false,
    pending,
  )
  assert.equal(beforeApply.wait, true)
  assert.equal(beforeApply.pending, pending)
  assert.equal(beforeApply.saveAfterHydration, false)

  const applied = settingsSaveDecision(hydratedSettings, false, pending)
  assert.equal(applied.wait, true)
  assert.equal(applied.pending, undefined)
  assert.equal(applied.saveAfterHydration, false)
})

test('an AI choice made during the first read writes after hydration', () => {
  const hydratedSettings = settings({ startingLevel: 4 })
  const decision = settingsSaveDecision(hydratedSettings, true, {
    settings: hydratedSettings,
    showAi: false,
  })

  assert.equal(decision.wait, true)
  assert.equal(decision.pending, undefined)
  assert.equal(decision.saveAfterHydration, true)
})

test('a save with no pending hydration writes at once', () => {
  const decision = settingsSaveDecision(settings(), false, undefined)

  assert.equal(decision.wait, false)
  assert.equal(decision.pending, undefined)
  assert.equal(decision.saveAfterHydration, false)
})

test('the game waits for a stored token before its first score read', () => {
  const gameSource = readFileSync(
    new URL('../apps/pentix-web/src/games/pentix/Game.tsx', import.meta.url),
    'utf8',
  )
  const appSource = readFileSync(
    new URL('../apps/pentix-web/src/App.tsx', import.meta.url),
    'utf8',
  )

  assert.match(
    gameSource,
    /restoring \|\| playerSettingsState === 'loading'/,
  )
  assert.match(
    appSource,
    /restoring=\{auth\.state\.status === 'restoring'\}/,
  )
})
