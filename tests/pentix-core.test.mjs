import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

import {
  AUTH_TOKEN_LENGTH,
  AUTH_TOKEN_PATTERN,
  AUTH_TOKEN_PREFIX,
  AUTH_TOKEN_RANDOM_BYTES,
  advancePentixGameSession,
  capturePieceLock,
  createBoardSnapshot,
  decodePieceHistory,
  encodePieceHistory,
  PIECE_HISTORY_VERSION,
  createMemoryLogger,
  createNoopLogger,
  normalizeCorrelationId,
  CORRELATION_ID_HEADER,
  CORRELATION_ID_MAX_LENGTH,
  createPentixGame,
  createTetrisGame,
  decodeBoardCells,
  decodeBoardLine,
  decodePieceIds,
  decodeTimestamp,
  encodeBoardCells,
  encodeBoardLine,
  encodePieceIds,
  encodeTimestamp,
  MAX_TIMESTAMP_MILLISECONDS,
  ensurePentixGamePieceAtIndex,
  createPentixGameSession,
  createUser,
  DEFAULT_USER_SETTINGS,
  mergeUserSettings,
  gameSessionEngine,
  Board,
  DEFAULT_BOARD_SIZE,
  PIECE_CATALOG,
  PIECES_BY_KEY,
  Piece,
  getOccupiedOffsets,
  normalizeAngle,
  canDemoPieceMoveDown,
  planDemoDestination,
  planDemoDestinationForOrientations,
  planDemoLastTickMove,
  DEFAULT_DEMO_ENGINE_ID,
  DEFAULT_DEMO_ENGINE_COUNT,
  DEMO_ACTION_CODES,
  MAX_SELECTED_DEMO_ENGINE_COUNT,
  SESSION_ACTIONS,
  DemoEngineRegistry,
  actionsToward,
  adaptAuthoredPlan,
  PENTIX_SUB_BRANCHES,
  comparePentixSubBranch,
  rankPentixCandidates,
  scorePentixCandidate,
  builtInDemoEngines,
  chatGpt6LunaExtraHighDemoEngine,
  defaultDemoEngineIds,
  demoEngineAvailableIds,
  gemini4ArgonHighDemoEngine,
  glm53MaxDemoEngine,
  isSelectableDemoEngineId,
  kimiK31ProMaxDemoEngine,
  mimoV26ProMaxDemoEngine,
  minimaxM4XhighDemoEngine,
  normalizeDemoEngineIds,
  pentixDemoEngine,
  qwen4MaxXhighDemoEngine,
  compareUtcDates,
  formatUtcDateInZone,
  isUtcDate,
  millisFromUtcDate,
  utcDateFromInstant,
  utcDateFromMillis,
  UTC_DATE_PATTERN,
  createDemoEngineInput,
  createDemoPlayback,
  createDemoSession,
  advanceDemoPlayback,
  playDemoSession,
  withSeededDemoMino,
  DEFAULT_DEMO_STARTING_LEVEL,
  DEMO_SEED_PIECE_KEY,
  demoCanPlaceAt,
  demoEngineRegistry,
  demoLandingRow,
  demoPieceCells,
  delphi5DemoEngine,
  expandCompactDemoSessionLog,
  EXTRA_LEVEL_BLOCK_COUNTS,
  extraLevelForBlockCount,
  formatLevelLabel,
  getDemoEngine,
  isDemoAction,
  MAX_EXTRA_LEVEL,
  MAX_GAME_LEVEL,
  MIN_GAME_LEVEL,
  drawablePieceIdsForExtraLevel,
  randomDemoEngine,
  replayPentixGameSession,
  toGameSessionResult,
  DEMO_BENCHMARK_CASE_COUNT,
  DEMO_BENCHMARK_PIECE_COUNT,
  DEMO_BENCHMARK_SUITE_VERSION,
  formatDemoBenchmarkEntry,
  formatDemoBenchmarkHeader,
  formatDemoBenchmarkTitle,
  runDemoBenchmarkCase,
  runDemoBenchmarkSuite,
  validateDemoBenchmarkSuite,
} from '#pentix/core'
import {
  commentFromSubject,
  parseArguments,
  resolveTitleFacts,
} from '../scripts/demo-benchmark.mjs'

const expectedCatalog = [
  [0, '1Line', 'none', [[0, 0]]],
  [1, '2Line', 'half', [[0, 0], [0, 1]]],
  [2, '3Line', 'half', [[0, 0], [-1, 0], [1, 0]]],
  [3, '3Corner', 'full', [[0, 0], [0, -1], [1, 0]]],
  [4, '4Line', 'half', [[0, 0], [-2, 0], [-1, 0], [1, 0]]],
  [5, '4Square', 'none', [[0, 0], [0, 1], [1, 1], [1, 0]]],
  [6, '4T', 'full', [[0, 0], [-1, 0], [1, 0], [0, -1]]],
  [7, '4L', 'full', [[0, 0], [-1, 0], [1, 0], [1, -1]]],
  [8, '4LMir', 'full', [[0, 0], [-1, -1], [-1, 0], [1, 0]]],
  [9, '4S', 'half', [[0, 0], [-1, 0], [0, -1], [1, -1]]],
  [10, '4SMir', 'half', [[0, 0], [-1, -1], [0, -1], [1, 0]]],
  [11, '5Line', 'half', [[0, 0], [-2, 0], [-1, 0], [1, 0], [2, 0]]],
  [12, '5Corner', 'full', [[-1, -1], [-1, 0], [-1, 1], [0, 1], [1, 1]]],
  [13, '5Cross', 'none', [[0, 0], [0, -1], [-1, 0], [0, 1], [1, 0]]],
  [14, '5T', 'full', [[0, 0], [1, -1], [0, -1], [-1, -1], [0, 1]]],
  [15, '5W', 'full', [[0, 0], [-1, 1], [0, 1], [1, 0], [1, -1]]],
  [16, '5U', 'full', [[0, 0], [-1, -1], [-1, 0], [1, 0], [1, -1]]],
  [17, '5L', 'full', [[0, 0], [-2, 0], [-1, 0], [1, 0], [1, -1]]],
  [18, '5LMir', 'full', [[0, 0], [-1, -1], [-1, 0], [1, 0], [2, 0]]],
  [19, '5S', 'full', [[0, 0], [0, -1], [-2, 0], [-1, 0], [1, -1]]],
  [20, '5SMir', 'full', [[0, 0], [0, -1], [-1, -1], [1, 0], [2, 0]]],
  [21, '5F', 'full', [[0, 0], [0, -1], [-1, 1], [0, 1], [1, 0]]],
  [22, '5FMir', 'full', [[0, 0], [0, -1], [-1, 0], [0, 1], [1, 1]]],
  [23, '5P', 'full', [[0, 0], [1, 0], [1, -1], [0, -1], [0, 1]]],
  [24, '5PMir', 'full', [[0, 0], [0, -1], [-1, -1], [-1, 0], [0, 1]]],
  [25, '5Z', 'half', [[0, 0], [0, -1], [-1, -1], [0, 1], [1, 1]]],
  [26, '5ZMir', 'half', [[0, 0], [1, -1], [0, -1], [-1, 1], [0, 1]]],
  [27, '5R', 'full', [[0, 0], [2, 0], [1, 0], [0, -1], [-1, 0]]],
  [28, '5RMir', 'full', [[0, 0], [1, 0], [0, -1], [-2, 0], [-1, 0]]],
]

const expectedDemoEngineIds = [
  'delphi5',
  'random',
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
  'pentix',
]

function offsetsToPairs(offsets) {
  return offsets.map(({ x, y }) => [x, y])
}

function createSelector(pieceIds) {
  let selectionIndex = 0
  return () => pieceIds[selectionIndex++]
}

/** The piece key of a settled filler cell in a hand-built board. */
const FILLER_PIECE_KEY = '4Square'

/** The action counts of a session that has applied no action yet. */
const zeroActions = Object.freeze({ moves: 0, rotates: 0, drops: 0 })

/** Zeroed per-piece counts keyed by every catalog piece. */
const zeroPieceCounts = Object.freeze(
  Object.fromEntries(PIECE_CATALOG.map((piece) => [piece.key, 0])),
)

/** A complete statistics snapshot for hand-built sessions. */
function statisticsFixture(overrides = {}) {
  return Object.freeze({
    score: 0,
    level: 1,
    clearedLines: 0,
    blocks: 0,
    actions: zeroActions,
    pieceCounts: zeroPieceCounts,
    ...overrides,
  })
}

/** A game whose piece sequence draws from `pieceIds` in order, or a selector. */
function createGame(selectPieceId, id = 'game-1') {
  return createPentixGame({
    id,
    selectPieceId: Array.isArray(selectPieceId)
      ? createSelector(selectPieceId)
      : selectPieceId,
  })
}

/** A session of `game` with the test ids. */
function createSession(game, id = 'session-1', userId = 'user-1') {
  return createPentixGameSession({ id, userId, game })
}

/**
 * A board of the default size, or of the given `0`/`1` rows. A settled cell
 * carries the filler piece key, so a lock keeps it.
 */
function boardFixture(rows) {
  const height = rows === undefined ? DEFAULT_BOARD_SIZE.height : rows.length
  const width = rows === undefined ? DEFAULT_BOARD_SIZE.width : rows[0].length
  const board = new Board(width, height)

  if (rows !== undefined) {
    rows.forEach((row, rowIndex) => {
      row.forEach((value, column) => {
        if (value === 1) {
          board.setCell(rowIndex, column, FILLER_PIECE_KEY)
        }
      })
    })
  }

  return board
}

/**
 * A complete session for hand-built state. Every field that a test does not
 * name takes the value of a fresh session.
 */
function sessionFixture({
  board = boardFixture(),
  statistics = statisticsFixture(),
  status = 'active',
  activePiece = { key: '1Line', angle: 0, origin: { row: 21, column: 6 } },
  gameId = 'game-1',
  nextPieceKey = '5T',
  nextPieceIndex = 1,
} = {}) {
  return Object.freeze({
    id: 'session-1',
    userId: 'user-1',
    gameId,
    status,
    board: createBoardSnapshot(board),
    statistics,
    activePiece: Object.freeze({
      key: activePiece.key,
      angle: activePiece.angle,
      origin: Object.freeze({ ...activePiece.origin }),
    }),
    nextPieceKey,
    nextPieceIndex,
  })
}

/** Every occupied cell of a board snapshot. */
function occupiedCells(board) {
  return board.rows.flat().filter((cell) => cell.isOccupied)
}

/** True when no cell of the board snapshot is occupied. */
function isBoardEmpty(board) {
  return occupiedCells(board).length === 0
}

/** Applies ticks until the active piece rests on the cell below it. */
function restingSession(game, session, limit = 40) {
  let state = { game, session }
  for (let ticks = 0; ticks < limit; ticks += 1) {
    if (!canDemoPieceMoveDown(state.session)) {
      break
    }
    state = gameSessionEngine.tick(state.session, state.game)
  }
  return state
}

test('piece catalog matches the Delphi source definitions', () => {
  assert.equal(PIECE_CATALOG.length, 29)

  const actualCatalog = PIECE_CATALOG.map((piece) => [
    piece.id,
    piece.key,
    piece.rotationMode,
    offsetsToPairs(piece.offsets),
  ])

  assert.deepEqual(actualCatalog, expectedCatalog)
  assert.equal(new Set(PIECE_CATALOG.map((piece) => piece.id)).size, 29)
  assert.equal(new Set(PIECE_CATALOG.map((piece) => piece.key)).size, 29)
  assert.equal(
    PIECE_CATALOG.some((piece) => piece.key.startsWith('bi') || 'name' in piece),
    false,
  )
})

test('rotation normalization follows the Delphi rules', () => {
  assert.equal(normalizeAngle(270, 'full'), 270)
  assert.equal(normalizeAngle(270, 'half'), 90)
  assert.equal(normalizeAngle(90, 'none'), 0)
  assert.equal(normalizeAngle(95, 'full'), 0)

  const piece = new Piece(PIECES_BY_KEY['3Corner'], 90)
  assert.deepEqual(offsetsToPairs(piece.occupiedOffsets), [
    [0, 0],
    [-1, 0],
    [0, -1],
  ])
})

test('5Corner preserves the legacy empty-origin geometry', () => {
  const cornerOffsets = offsetsToPairs(PIECES_BY_KEY['5Corner'].offsets)
  assert.equal(
    cornerOffsets.some(([x, y]) => x === 0 && y === 0),
    false,
  )
})

test('shared piece definitions stay immutable at runtime', () => {
  const cornerOffset = PIECES_BY_KEY['3Corner'].offsets[0]

  assert.equal(Object.isFrozen(cornerOffset), true)
  assert.throws(() => {
    cornerOffset.x = 99
  }, TypeError)
  assert.deepEqual(offsetsToPairs(PIECES_BY_KEY['3Corner'].offsets), [
    [0, 0],
    [0, -1],
    [1, 0],
  ])
})

test('board cells can be addressed consistently', () => {
  const board = new Board(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height)

  assert.equal(board.width, 12)
  assert.equal(board.height, 22)
  assert.equal(board.getCell(0, 0).isOccupied, false)

  board.setCell(5, 4, '4T')
  assert.deepEqual(board.getCell(5, 4), {
    row: 5,
    column: 4,
    isOccupied: true,
    pieceKey: '4T',
  })

  board.clearCell(5, 4)
  assert.equal(board.getCell(5, 4).isOccupied, false)
})

test('board cell snapshots cannot be mutated directly', () => {
  const board = new Board(DEFAULT_BOARD_SIZE.width, DEFAULT_BOARD_SIZE.height)
  const cell = board.setCell(5, 4, '4T')
  const rows = board.toRows()

  assert.equal(Object.isFrozen(cell), true)
  assert.equal(Object.isFrozen(rows), true)
  assert.equal(Object.isFrozen(rows[5]), true)
  assert.throws(() => {
    cell.pieceKey = '3Corner'
  }, TypeError)
  assert.deepEqual(board.getCell(5, 4), {
    row: 5,
    column: 4,
    isOccupied: true,
    pieceKey: '4T',
  })
})

test('occupied offsets can be computed without a Piece instance', () => {
  assert.deepEqual(
    offsetsToPairs(getOccupiedOffsets(PIECES_BY_KEY['2Line'].offsets, 270, 'half')),
    [
      [0, 0],
      [1, 0],
    ],
  )
})

test('game initializer creates an independent serializable default game', () => {
  const game = createGame(createSelector([3, 14]))

  assert.equal(game.id, 'game-1')
  assert.equal(game.name, '')
  assert.deepEqual([game.board.width, game.board.height], [12, 22])
  assert.equal(isBoardEmpty(game.board), true)
  assert.deepEqual(game.pieceIds, [3, 14])
  assert.ok(
    game.pieceIds.every((pieceId) =>
      PIECE_CATALOG.some((piece) => piece.id === pieceId),
    ),
  )
  assert.doesNotThrow(() => JSON.stringify(game))
})

test('game initializer accepts a custom name and validates piece IDs', () => {
  const game = createPentixGame({
    id: 'game-2',
    name: 'Evening game',
    selectPieceId: createSelector([1, 2]),
  })

  assert.equal(game.name, 'Evening game')
  assert.throws(
    () =>
      createGame(() => 99, 'game-3'),
    /Unknown Pentix piece id/,
  )
})

test('game session initializer starts from its parent game', () => {
  const game = createGame(createSelector([3, 14]))
  const session = createSession(game)

  assert.equal(session.id, 'session-1')
  assert.equal(session.userId, 'user-1')
  assert.equal(session.gameId, 'game-1')
  assert.equal(session.status, 'active')
  assert.equal('sessionId' in session, false)
  assert.notEqual(session.board, game.board)
  assert.deepEqual([session.board.width, session.board.height], [12, 22])
  assert.equal(isBoardEmpty(session.board), true)
  assert.deepEqual(session.statistics, statisticsFixture())
  assert.deepEqual(session.activePiece.origin, { row: 1, column: 6 })
  assert.equal(session.activePiece.angle, 0)
  assert.equal(session.activePiece.key, '3Corner')
  assert.equal(session.nextPieceKey, '5T')
  assert.equal(session.nextPieceIndex, 1)
  assert.doesNotThrow(() => JSON.stringify(session))
})


test('next-piece advancement extends the game and preserves session fields', () => {
  let game = createGame(createSelector([3, 14]))
  let session = createSession(game)

  const firstAdvance = advancePentixGameSession(
    session,
    game,
    () => 6,
  )
  game = firstAdvance.game
  session = firstAdvance.session

  assert.deepEqual(game.pieceIds, [3, 14, 6])
  assert.equal(session.activePiece.key, '5T')
  assert.equal(session.activePiece.angle, 0)
  assert.deepEqual(session.activePiece.origin, { row: 1, column: 6 })
  assert.equal(session.nextPieceKey, '4T')
  assert.equal(session.nextPieceIndex, 2)
  assert.equal(session.userId, 'user-1')
  assert.equal(session.gameId, 'game-1')
  assert.deepEqual(session.statistics, statisticsFixture())

  const secondAdvance = advancePentixGameSession(
    session,
    game,
    () => 1,
  )
  assert.deepEqual(secondAdvance.game.pieceIds, [3, 14, 6, 1])
  assert.equal(secondAdvance.session.activePiece.key, '4T')
  assert.equal(secondAdvance.session.nextPieceKey, '2Line')
  assert.equal(secondAdvance.session.nextPieceIndex, 3)
})

test('sessions using one game share sequence values without sharing state', () => {
  const game = createGame(createSelector([3, 14]), 'shared-game')
  const firstSession = createSession(game)
  const secondSession = createSession(game, 'session-2')

  assert.notEqual(firstSession.board, secondSession.board)
  assert.equal(firstSession.activePiece.key, secondSession.activePiece.key)
  assert.equal(firstSession.nextPieceKey, secondSession.nextPieceKey)

  const advanced = advancePentixGameSession(
    firstSession,
    game,
    () => 6,
  )

  assert.deepEqual(advanced.game.pieceIds, [3, 14, 6])
  assert.equal(advanced.session.nextPieceIndex, 2)
  assert.equal(advanced.session.activePiece.key, '5T')
  assert.equal(secondSession.nextPieceIndex, 1)
  assert.equal(secondSession.activePiece.key, '3Corner')
})

test('user initializer creates a frozen snapshot with a trimmed name', () => {
  const user = createUser({
    id: 'user-1',
    name: '  Ada  ',
  })

  assert.deepEqual(user, {
    id: 'user-1',
    name: 'Ada',
    type: 'human',
    isAdmin: false,
  })
  assert.equal(Object.isFrozen(user), true)
  assert.doesNotThrow(() => JSON.stringify(user))
})

test('an AI user keeps its engine binding', () => {
  const user = createUser({
    id: 'engine-user-1',
    name: 'Random',
    type: 'ai',
    engineId: '  random  ',
  })

  assert.deepEqual(user, {
    id: 'engine-user-1',
    name: 'Random',
    type: 'ai',
    engineId: 'random',
    isAdmin: false,
  })
})

test('user initializer keeps an admin flag and defaults it to false', () => {
  const admin = createUser({ id: 'user-1', name: 'Ada', isAdmin: true })
  const player = createUser({ id: 'user-2', name: 'Grace' })

  assert.equal(admin.isAdmin, true)
  assert.equal(player.isAdmin, false)
})

test('user initializer rejects a non-boolean admin flag', () => {
  assert.throws(
    () => createUser({ id: 'user-1', name: 'Ada', isAdmin: 'yes' }),
    /User isAdmin must be a boolean/,
  )
  assert.throws(
    () => createUser({ id: 'user-1', name: 'Ada', isAdmin: 1 }),
    /User isAdmin must be a boolean/,
  )
})

test('user initializer rejects an empty engine id', () => {
  assert.throws(
    () => createUser({ id: 'user-1', name: 'Ada', engineId: '   ' }),
    /User engineId must not be empty/,
  )
})

test('user initializer rejects empty ids and names', () => {
  assert.throws(
    () => createUser({ id: '   ', name: 'Ada' }),
    /User id must not be empty/,
  )
  assert.throws(
    () => createUser({ id: 'user-1', name: '   ' }),
    /User name must not be empty/,
  )
})

test('the auth token form comes from the prefix and the random byte count', () => {
  assert.equal(AUTH_TOKEN_PREFIX, 'ptx_')
  assert.equal(AUTH_TOKEN_RANDOM_BYTES, 32)
  assert.equal(AUTH_TOKEN_LENGTH, 47)
  assert.equal(AUTH_TOKEN_PATTERN.source, '^ptx_[A-Za-z0-9_-]{43}$')
  assert.equal(AUTH_TOKEN_PATTERN.flags, 'u')
})

test('game session creation requires a non-empty userId', () => {
  const game = createGame(createSelector([3, 14]))

  assert.throws(
    () =>
      createPentixGameSession({
        id: 'session-1',
        userId: '   ',
        game,
      }),
    /userId must not be empty/,
  )
})

test('movement shifts the active piece and respects walls', () => {
  const game = createGame(createSelector([3, 14]))
  const session = createSession(game)

  const movedRight = gameSessionEngine.move(session, 'right')
  assert.equal(movedRight.activePiece.origin.column, 7)
  assert.equal(movedRight.activePiece.origin.row, 1)

  const movedLeft = gameSessionEngine.move(session, 'left')
  assert.equal(movedLeft.activePiece.origin.column, 5)

  let atWall = session
  for (let i = 0; i < 10; i++) {
    atWall = gameSessionEngine.move(atWall, 'left')
  }
  assert.equal(atWall.activePiece.origin.column, 0)
  assert.equal(gameSessionEngine.move(atWall, 'left'), atWall)
})

test('rotation advances the angle in open space', () => {
  const game = createGame(createSelector([3, 14]))
  const session = createSession(game)

  const clockwise = gameSessionEngine.rotate(session, 'clockwise')
  assert.equal(clockwise.activePiece.angle, 270)
  assert.deepEqual(clockwise.activePiece.origin, { row: 1, column: 6 })
  assert.equal(clockwise.board, session.board)
})

test('a tick moves the active piece down one row', () => {
  const game = createGame(createSelector([3, 14]))
  const session = createSession(game)

  const ticked = gameSessionEngine.tick(session, game)
  assert.equal(ticked.session.activePiece.origin.row, 2)
  assert.equal(
    isBoardEmpty(ticked.session.board),
    true,
  )
})

test('a drop scores and moves to the bottom without locking', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const session = createSession(game)

  const dropped = gameSessionEngine.drop(session, game)
  assert.equal(dropped.session.status, 'active')
  assert.equal(dropped.session.activePiece.origin.row, 21)
  assert.equal(
    isBoardEmpty(dropped.session.board),
    true,
  )
  assert.equal(dropped.session.statistics.score, 6)
})

test('a tick after a drop locks, scores, and spawns the next piece', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const session = createSession(game)

  const dropped = gameSessionEngine.drop(session, game)
  const settled = gameSessionEngine.tick(dropped.session, dropped.game, () => 6)

  assert.equal(settled.session.status, 'active')
  assert.equal(settled.session.statistics.score, 9)
  assert.equal(settled.session.statistics.blocks, 1)
  assert.equal(settled.session.statistics.clearedLines, 0)
  assert.equal(settled.session.activePiece.key, '5T')
  assert.deepEqual(settled.session.activePiece.origin, { row: 1, column: 6 })
  assert.equal(settled.session.nextPieceKey, '4T')
  assert.equal(settled.session.nextPieceIndex, 2)
  assert.equal(
    occupiedCells(settled.session.board).length,
    3,
  )
})

test('settling clears a full line and awards line and empty-field bonuses', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const board = boardFixture()
  for (let column = 0; column < 12; column++) {
    if (column !== 6) {
      board.setCell(21, column, FILLER_PIECE_KEY)
    }
  }
  const session = sessionFixture({
    board,
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture(),
    activePiece: { key: '1Line', angle: 0, origin: { row: 21, column: 6 } },
    nextPieceKey: '5T',
    nextPieceIndex: 1,
  })

  const settled = gameSessionEngine.tick(session, game, () => 6)

  assert.equal(settled.session.status, 'active')
  assert.equal(settled.session.statistics.score, 1012)
  assert.equal(settled.session.statistics.clearedLines, 1)
  assert.equal(settled.session.statistics.blocks, 1)
  assert.equal(
    isBoardEmpty(settled.session.board),
    true,
  )
})

test('capturePieceLock records a lock with no clear', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const session = createSession(game)
  const dropped = gameSessionEngine.drop(session, game)
  const settled = gameSessionEngine.tick(dropped.session, dropped.game, () => 6)
  const { origin, angle, key } = dropped.session.activePiece

  const entry = capturePieceLock(dropped.session, settled.session)

  assert.deepEqual(entry, [
    PIECES_BY_KEY[key].id,
    angle / 90,
    origin.row,
    origin.column,
  ])
  assert.equal(entry.length, 4)
  assert.equal(
    capturePieceLock(session, gameSessionEngine.tick(session, game).session),
    undefined,
  )
  assert.equal(capturePieceLock(session, session), undefined)

  const board = boardFixture()
  board.setCell(1, 5, FILLER_PIECE_KEY)
  const blocked = sessionFixture({
    board,
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 6 } },
  })
  assert.equal(
    capturePieceLock(blocked, gameSessionEngine.move(blocked, 'left')),
    undefined,
  )
})

test('capturePieceLock records a cleared row with its placed colours', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const board = boardFixture()
  for (let column = 0; column < 12; column += 1) {
    if (column !== 6) {
      board.setCell(21, column, FILLER_PIECE_KEY)
    }
  }
  const session = sessionFixture({
    board,
    gameId: game.id,
    activePiece: { key: '1Line', angle: 0, origin: { row: 21, column: 6 } },
  })

  const settled = gameSessionEngine.tick(session, game, () => 6)
  const entry = capturePieceLock(session, settled.session)

  assert.deepEqual(entry.slice(0, 4), [0, 0, 21, 6])
  assert.equal(entry.length, 5)
  assert.equal(entry[4].length, 1)
  assert.equal(entry[4][0][0], 21)
  const fillerByte = PIECES_BY_KEY[FILLER_PIECE_KEY].id + 1
  assert.deepEqual([...Buffer.from(entry[4][0][1], 'base64')], [
    fillerByte,
    fillerByte,
    fillerByte,
    fillerByte,
    fillerByte,
    fillerByte,
    1,
    fillerByte,
    fillerByte,
    fillerByte,
    fillerByte,
    fillerByte,
  ])
})

test('capturePieceLock records every cleared row in ascending order', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const board = boardFixture()
  for (const row of [20, 21]) {
    for (let column = 0; column < 12; column += 1) {
      if (column !== 6) {
        board.setCell(row, column, FILLER_PIECE_KEY)
      }
    }
  }
  const session = sessionFixture({
    board,
    gameId: game.id,
    activePiece: { key: '4Line', angle: 90, origin: { row: 19, column: 6 } },
  })

  const settled = gameSessionEngine.tick(session, game, () => 6)
  const entry = capturePieceLock(session, settled.session)

  assert.equal(settled.session.statistics.clearedLines, 2)
  assert.deepEqual(entry.slice(0, 4), [4, 1, 19, 6])
  assert.deepEqual(entry[4].map((line) => line[0]), [20, 21])
  const bytes = [...Buffer.from(entry[4][0][1], 'base64')]
  assert.equal(bytes[6], 5)
  assert.equal(bytes[0], PIECES_BY_KEY[FILLER_PIECE_KEY].id + 1)
})

test('piece history encodes as one versioned document', () => {
  const entries = [
    [10, 0, 18, 5],
    [1, 1, 21, 5, [[21, 'CwsLCwsCAgsLCwsL']]],
  ]

  const text = encodePieceHistory(entries)

  assert.equal(PIECE_HISTORY_VERSION, 1)
  assert.equal(
    text,
    '{"v":1,"e":[[10,0,18,5],[1,1,21,5,[[21,"CwsLCwsCAgsLCwsL"]]]]}',
  )
  assert.deepEqual(decodePieceHistory(JSON.parse(text)), entries)
  assert.throws(
    () => decodePieceHistory({ v: 2, e: [] }),
    /Unsupported piece history version 2\./,
  )
  assert.throws(
    () => decodePieceHistory({ v: 1, e: [[1, 0, 21, 5, []]] }),
    /cleared lines must be a non-empty array/,
  )
  assert.throws(
    () => decodePieceHistory({ v: 1, e: [[999, 0, 21, 5]] }),
    /is not in the piece catalog/,
  )
  assert.throws(
    () => decodePieceHistory({ v: 1, e: [[1, 4, 21, 5]] }),
    /angleStep must be 0 to 3/,
  )
  assert.throws(
    () => decodePieceHistory({ v: 1, e: [[1, 0, -1, 5]] }),
    /must not be negative/,
  )
})

test('a blocked spawn sets game-over', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const board = boardFixture()
  for (let column = 4; column <= 8; column++) {
    board.setCell(1, column, FILLER_PIECE_KEY)
  }
  const session = sessionFixture({
    board,
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture(),
    activePiece: { key: '1Line', angle: 0, origin: { row: 21, column: 6 } },
    nextPieceKey: '5T',
    nextPieceIndex: 1,
  })

  const settled = gameSessionEngine.tick(session, game, () => 6)

  assert.equal(settled.session.status, 'game-over')
  assert.equal(settled.session.statistics.blocks, 1)
  assert.equal(settled.session.activePiece.key, '5T')
})

test('a piece cannot move into a buried cell', () => {
  const board = boardFixture()
  board.setCell(1, 6, FILLER_PIECE_KEY)
  const game = createGame(createSelector([1, 3]))
  const session = sessionFixture({
    board,
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture(),
    activePiece: { key: '2Line', angle: 0, origin: { row: 1, column: 5 } },
    nextPieceKey: '3Corner',
    nextPieceIndex: 1,
  })

  assert.equal(gameSessionEngine.move(session, 'right'), session)
})

test('rotation kicks away from the right wall', () => {
  const board = boardFixture()
  const game = createGame(createSelector([1, 3]))
  const session = sessionFixture({
    board,
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture(),
    activePiece: { key: '2Line', angle: 0, origin: { row: 1, column: 11 } },
    nextPieceKey: '3Corner',
    nextPieceIndex: 1,
  })

  const rotated = gameSessionEngine.rotate(session, 'clockwise')
  assert.equal(rotated.activePiece.angle, 90)
  assert.equal(rotated.activePiece.origin.column, 10)
})

test('a blocked rotation leaves the session unchanged', () => {
  const board = boardFixture()
  board.setCell(1, 6, FILLER_PIECE_KEY)
  const game = createGame(createSelector([1, 3]))
  const session = sessionFixture({
    board,
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture(),
    activePiece: { key: '2Line', angle: 0, origin: { row: 1, column: 5 } },
    nextPieceKey: '3Corner',
    nextPieceIndex: 1,
  })

  assert.equal(gameSessionEngine.rotate(session, 'clockwise'), session)
})

test('successful moves, rotations, and drops are counted as actions', () => {
  const game = createGame(createSelector([3, 14, 6]))
  let session = createSession(game)
  assert.deepEqual(session.statistics.actions, zeroActions)

  session = gameSessionEngine.move(session, 'left')
  session = gameSessionEngine.move(session, 'right')
  assert.deepEqual(session.statistics.actions, {
    moves: 2,
    rotates: 0,
    drops: 0,
  })

  session = gameSessionEngine.rotate(session, 'clockwise')
  assert.equal(session.statistics.actions.rotates, 1)

  session = gameSessionEngine.drop(session, game).session
  assert.equal(session.statistics.actions.drops, 1)
})

test('blocked moves and rotations are not counted as actions', () => {
  const board = boardFixture()
  board.setCell(1, 6, FILLER_PIECE_KEY)
  const game = createGame(createSelector([1, 3]))
  const session = sessionFixture({
    board,
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture(),
    activePiece: { key: '2Line', angle: 0, origin: { row: 1, column: 5 } },
    nextPieceKey: '3Corner',
    nextPieceIndex: 1,
  })

  assert.equal(gameSessionEngine.move(session, 'right'), session)
  assert.equal(gameSessionEngine.rotate(session, 'clockwise'), session)
  assert.equal(session.statistics.actions.moves, 0)
  assert.equal(session.statistics.actions.rotates, 0)
})

test('gravity ticks do not count as actions', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const session = createSession(game)

  const ticked = gameSessionEngine.tick(session, game).session

  assert.equal(ticked.activePiece.origin.row, 2)
  assert.deepEqual(ticked.statistics.actions, zeroActions)
})

test('a fresh session starts with zeroed action and per-piece statistics', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const session = createSession(game)

  assert.deepEqual(session.statistics.actions, zeroActions)
  assert.deepEqual(
    Object.keys(session.statistics.pieceCounts).sort(),
    PIECE_CATALOG.map((piece) => piece.key).sort(),
  )
  for (const piece of PIECE_CATALOG) {
    assert.equal(session.statistics.pieceCounts[piece.key], 0)
  }
})

test('a settle increments only the locked piece count', () => {
  const game = createGame(createSelector([0, 1, 3]))
  const session = createSession(game)
  const lockedKey = session.activePiece.key

  const dropped = gameSessionEngine.drop(session, game)
  assert.equal(dropped.session.statistics.pieceCounts[lockedKey], 0)

  const settled = gameSessionEngine.tick(dropped.session, dropped.game).session
  assert.equal(settled.statistics.blocks, 1)
  assert.equal(settled.statistics.pieceCounts[lockedKey], 1)
  for (const piece of PIECE_CATALOG) {
    if (piece.key !== lockedKey) {
      assert.equal(settled.statistics.pieceCounts[piece.key], 0)
    }
  }
})

test('level advances after thirty locked pieces', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const board = boardFixture()
  const session = sessionFixture({
    board,
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture({ blocks: 29 }),
    activePiece: { key: '1Line', angle: 0, origin: { row: 21, column: 5 } },
    nextPieceKey: '5T',
    nextPieceIndex: 1,
  })

  const settled = gameSessionEngine.tick(session, game, () => 6)
  assert.equal(settled.session.statistics.blocks, 30)
  assert.equal(settled.session.statistics.level, 2)
})

test('the extra level follows the locked-piece thresholds', () => {
  const counts = [0, 499, 500, 999, 1000, 1499, 1500, 2400]

  assert.deepEqual(
    counts.map((blocks) => extraLevelForBlockCount(blocks)),
    [0, 0, 1, 1, 2, 2, 3, 3],
  )
  assert.deepEqual([...EXTRA_LEVEL_BLOCK_COUNTS], [500, 1000, 1500])
  assert.equal(extraLevelForBlockCount(2400), MAX_EXTRA_LEVEL)
})

test('the level label writes an extra level as a fraction', () => {
  assert.equal(formatLevelLabel(9, 0), '9')
  assert.equal(formatLevelLabel(9, 1), '9.1')
  assert.equal(formatLevelLabel(9, 2), '9.2')
  assert.equal(formatLevelLabel(9, 3), '9.3')
  assert.equal(formatLevelLabel(3, 0), '3')
})

test('the 500th locked piece starts extra level 1 and keeps the level 9 score', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const session = sessionFixture({
    board: boardFixture(),
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture({ level: 9, blocks: 499 }),
    activePiece: { key: '4Line', angle: 0, origin: { row: 21, column: 6 } },
    nextPieceKey: '5T',
    nextPieceIndex: 1,
  })

  const settled = gameSessionEngine.tick(session, game, () => 6)
  const statistics = settled.session.statistics

  assert.equal(statistics.blocks, 500)
  assert.equal(statistics.level, 9)
  assert.equal(extraLevelForBlockCount(statistics.blocks), 1)
  assert.equal(statistics.score, 4 * 9)
  assert.deepEqual(Object.keys(statistics).sort(), [
    'actions',
    'blocks',
    'clearedLines',
    'level',
    'pieceCounts',
    'score',
  ])
})

test('an extra level narrows the drawn piece to an allowed one', () => {
  function drawAt(blocks, pinnedPieceId) {
    const game = createGame(createSelector([3, 14]))
    const session = sessionFixture({
      board: boardFixture(),
      gameId: game.id,
      status: 'active',
      statistics: statisticsFixture({ level: 9, blocks: blocks - 1 }),
      activePiece: { key: '1Line', angle: 0, origin: { row: 21, column: 6 } },
      nextPieceKey: '5T',
      nextPieceIndex: 1,
    })

    return gameSessionEngine.tick(session, game, () => pinnedPieceId).session
  }

  assert.equal(drawAt(500, 0).nextPieceKey, '2Line')
  assert.equal(drawAt(1000, 1).nextPieceKey, '3Line')

  const level3 = drawAt(1500, 2)
  assert.equal(level3.nextPieceKey, '4Line')
  assert.equal(PIECES_BY_KEY[level3.nextPieceKey].offsets.length, 4)
})

test('a preview drawn before the threshold still spawns', () => {
  const game = createGame(createSelector([3, 0, 6]))
  const session = sessionFixture({
    board: boardFixture(),
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture({ level: 9, blocks: 499 }),
    activePiece: { key: '4Line', angle: 0, origin: { row: 21, column: 6 } },
    nextPieceKey: '1Line',
    nextPieceIndex: 1,
  })

  const settled = gameSessionEngine.tick(session, game, () => 6)

  assert.equal(extraLevelForBlockCount(settled.session.statistics.blocks), 1)
  assert.equal(settled.session.activePiece.key, '1Line')
})

test('the demo seed mino stays on the board at an extra level', () => {
  const game = createGame(createSelector([3, 14, 6]))
  const demo = createDemoSession({
    id: 'session-demo',
    userId: 'user-1',
    game,
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn: 0,
  })

  let currentGame = game
  let settled = {
    ...demo,
    statistics: { ...demo.statistics, blocks: 999 },
  }
  while (settled.statistics.blocks === 999 && settled.status === 'active') {
    const result = gameSessionEngine.tick(settled, currentGame, () => 6)
    currentGame = result.game
    settled = result.session
  }

  const seedCell = settled.board.rows[settled.board.height - 2][0]
  assert.equal(settled.statistics.blocks, 1000)
  assert.equal(extraLevelForBlockCount(settled.statistics.blocks), 2)
  assert.equal(seedCell.isOccupied, true)
  assert.equal(seedCell.pieceKey, DEMO_SEED_PIECE_KEY)
})

test('an extra level never rewrites a stored piece sequence', () => {
  const game = createGame(createSelector([0, 14]))
  const extended = ensurePentixGamePieceAtIndex(
    game,
    3,
    () => 0,
    drawablePieceIdsForExtraLevel(1),
  )

  assert.equal(extended.pieceIds[0], 0)
  assert.equal(extended.pieceIds[1], 14)
  assert.equal(extended.pieceIds[2], 1)
  assert.equal(extended.pieceIds[3], 1)
})

test('the next-piece advance draws from the extra-level set', () => {
  const game = createGame(createSelector([3, 14]))
  const session = sessionFixture({
    board: boardFixture(),
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture({ level: 9, blocks: 600 }),
    activePiece: { key: '5T', angle: 0, origin: { row: 1, column: 6 } },
    nextPieceKey: '5T',
    nextPieceIndex: 1,
  })

  const advanced = advancePentixGameSession(session, game, () => 0)

  assert.equal(advanced.session.activePiece.key, '5T')
  assert.equal(advanced.session.nextPieceKey, '2Line')
})

test('finished sessions ignore gameplay commands', () => {
  const game = createGame(createSelector([3, 14]))
  const board = boardFixture()
  const session = sessionFixture({
    board,
    gameId: game.id,
    status: 'game-over',
    statistics: statisticsFixture(),
    activePiece: { key: '3Corner', angle: 0, origin: { row: 1, column: 6 } },
    nextPieceKey: '5T',
    nextPieceIndex: 1,
  })

  assert.equal(gameSessionEngine.move(session, 'left'), session)
  assert.equal(gameSessionEngine.rotate(session, 'clockwise'), session)
  assert.equal(gameSessionEngine.tick(session, game).session, session)
  assert.equal(gameSessionEngine.drop(session, game).session, session)
})

test('createPentixGame exposes the full catalog as its available piece set', () => {
  const game = createGame(createSelector([3, 14]))

  assert.deepEqual(
    [...game.availablePieceIds],
    PIECE_CATALOG.map((piece) => piece.id),
  )
})

test('createTetrisGame exposes the four-mino set and Tetris board size', () => {
  const game = createTetrisGame({
    id: 'game-tetris',
    selectPieceId: createSelector([4, 5]),
  })
  const tetrominoIds = PIECE_CATALOG.filter(
    (piece) => piece.offsets.length === 4,
  ).map((piece) => piece.id)

  assert.deepEqual([...game.availablePieceIds], tetrominoIds)
  assert.deepEqual([game.board.width, game.board.height], [10, 20])
  assert.equal(game.pieceIds.length, 2)
  assert.ok(
    game.pieceIds.every((pieceId) => tetrominoIds.includes(pieceId)),
  )
})

test('a preset sequence is drawn only from its available piece set', () => {
  const game = createTetrisGame({ id: 'game-tetris' })
  const extended = ensurePentixGamePieceAtIndex(game, 40)

  assert.ok(extended.pieceIds.length >= 41)
  assert.ok(
    extended.pieceIds.every((pieceId) =>
      extended.availablePieceIds.includes(pieceId),
    ),
  )
})

test('the arbitrary game builder is not part of the public API', async () => {
  const publicApi = await import('#pentix/core')

  assert.equal('createPentixGameWithPieces' in publicApi, false)
  assert.equal(typeof publicApi.createTetrisGame, 'function')
})
test('replay reconstructs moves and rotations like live play', () => {
  const game = createGame(createSelector([3, 14]))
  let live = createSession(game)
  live = gameSessionEngine.move(live, 'right')
  live = gameSessionEngine.move(live, 'right')
  live = gameSessionEngine.rotate(live, 'clockwise')

  const log = {
    sessionId: 'session-1',
    userId: 'user-1',
    gameId: 'game-1',
    pieces: [{ pieceId: 3, actions: 'RRC' }],
  }

  assert.deepEqual(replayPentixGameSession(log, game), live)

  let anticlockwise = createSession(game, 'session-2')
  anticlockwise = gameSessionEngine.move(anticlockwise, 'left')
  anticlockwise = gameSessionEngine.rotate(anticlockwise, 'counterclockwise')

  const anticlockwiseLog = {
    sessionId: 'session-2',
    userId: 'user-1',
    gameId: 'game-1',
    pieces: [{ pieceId: 3, actions: 'LA' }],
  }

  assert.deepEqual(replayPentixGameSession(anticlockwiseLog, game), anticlockwise)
})

test('a session result keeps statistics and opening fields', () => {
  const game = createGame(createSelector([3, 14]))
  const session = createSession(game)
  const result = toGameSessionResult(session, { level: 6, seedColumn: 2 })

  assert.equal(result.id, session.id)
  assert.equal(result.userId, session.userId)
  assert.equal(result.gameId, session.gameId)
  assert.equal(result.status, session.status)
  assert.deepEqual(result.statistics, session.statistics)
  assert.equal(result.level, 6)
  assert.equal(result.seedColumn, 2)
  assert.equal('board' in result, false)
  assert.equal(Object.isFrozen(result), true)
})

test('a replayed human session derives its result', () => {
  const game = createGame(createSelector([3, 14]))
  const log = {
    sessionId: 'session-1',
    userId: 'user-1',
    gameId: 'game-1',
    level: 6,
    pieces: [{ pieceId: 3, actions: 'H' }],
  }
  const session = replayPentixGameSession(log, game)
  const result = toGameSessionResult(session, { level: log.level })

  assert.equal(result.id, log.sessionId)
  assert.equal(result.userId, log.userId)
  assert.equal(result.gameId, log.gameId)
  assert.equal(result.status, session.status)
  assert.deepEqual(result.statistics, session.statistics)
  assert.equal(result.level, 6)
  assert.equal(result.seedColumn, undefined)
})

test('replay folds a gravity tick like live play', () => {
  const game = createGame(createSelector([3, 14]))
  const live = createSession(game)
  const ticked = gameSessionEngine.tick(live, game)

  const log = {
    sessionId: 'session-1',
    userId: 'user-1',
    gameId: 'game-1',
    pieces: [{ pieceId: 3, actions: 'T' }],
  }

  assert.deepEqual(replayPentixGameSession(log, game), ticked.session)
})

test('replay applies the opening level and the demo seed', () => {
  const game = createGame(createSelector([3, 14]), 'game-demo')
  let live = createDemoSession({
    id: 'session-demo',
    userId: 'engine-user-1',
    game,
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn: 7,
  })
  live = gameSessionEngine.move(live, 'right')

  const log = {
    sessionId: 'session-demo',
    userId: 'engine-user-1',
    gameId: 'game-demo',
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn: 7,
    pieces: [{ pieceId: 3, actions: 'R' }],
  }

  assert.deepEqual(replayPentixGameSession(log, game), live)
})

test('a log without demo fields replays at the default level and seedless', () => {
  const game = createGame(createSelector([3, 14]))
  const log = {
    sessionId: 'session-1',
    userId: 'user-1',
    gameId: 'game-1',
    pieces: [],
  }

  const replayed = replayPentixGameSession(log, game)

  assert.equal(replayed.statistics.level, 1)
  assert.equal(
    isBoardEmpty(replayed.board),
    true,
  )
})

test('replay folds a hard drop like live play', () => {
  const game = createGame(createSelector([3, 14]))
  const live = createSession(game)
  const dropped = gameSessionEngine.drop(live, game)

  const log = {
    sessionId: 'session-1',
    userId: 'user-1',
    gameId: 'game-1',
    pieces: [{ pieceId: 3, actions: 'H' }],
  }

  assert.deepEqual(replayPentixGameSession(log, game), dropped.session)
})

test('replay reproduces the recorded action and per-piece statistics', () => {
  const game = createGame(createSelector([3, 14, 6]))
  let live = createSession(game)
  live = gameSessionEngine.move(live, 'right')
  live = gameSessionEngine.rotate(live, 'clockwise')
  live = gameSessionEngine.drop(live, game).session
  live = gameSessionEngine.tick(live, game).session

  const log = {
    sessionId: 'session-1',
    userId: 'user-1',
    gameId: 'game-1',
    pieces: [{ pieceId: 3, actions: 'RCHT' }],
  }
  const replayed = replayPentixGameSession(log, game)

  assert.deepEqual(replayed.statistics.actions, live.statistics.actions)
  assert.deepEqual(replayed.statistics.pieceCounts, live.statistics.pieceCounts)
  assert.deepEqual(live.statistics.actions, {
    moves: 1,
    rotates: 1,
    drops: 1,
  })
  assert.equal(live.statistics.pieceCounts['3Corner'], 1)
})

test('a hard drop with no space below settles immediately without drop score', () => {
  const game = createGame(createSelector([5, 6]))
  const board = boardFixture()
  const session = sessionFixture({
    board,
    gameId: game.id,
    status: 'active',
    statistics: statisticsFixture({ level: 2 }),
    activePiece: { key: '4Square', angle: 0, origin: { row: 20, column: 5 } },
    nextPieceKey: '4T',
    nextPieceIndex: 1,
  })

  const result = gameSessionEngine.drop(session, game)

  // The piece is already resting on the bottom, so the drop locks it instead
  // of awarding fall-distance score for no movement.
  assert.equal(result.session.statistics.blocks, 1)
  assert.equal(result.session.statistics.actions.drops, 1)
  assert.equal(result.session.activePiece.key, '4T')
  assert.equal(result.session.statistics.score, 8)
})

test('a hard drop with space below still awards fall-distance score', () => {
  const game = createGame(createSelector([5, 6]))
  const live = createSession(game)

  const result = gameSessionEngine.drop(live, game)

  assert.equal(result.session.statistics.blocks, 0)
  assert.ok(result.session.statistics.score > 0)
  assert.equal(result.session.status, 'active')
})

test('demo planner randomly picks among equally best destinations', () => {
  const game = createGame(() => 0 )
  const session = createSession(game)

  const destination = planDemoDestination(session)

  // `1Line` can drop anywhere on an empty board. Only the two corner columns
  // reach two contacts (floor + side wall); they tie on every criterion, so the
  // planner picks one of them at random.
  assert.equal(destination.angle, 0)
  assert.ok(destination.column === 0 || destination.column === 11)
})

test('demo planner completes a line when one placement would clear it', () => {
  const board = new Board(3, 3)
  board.setCell(2, 0, FILLER_PIECE_KEY)
  board.setCell(2, 1, FILLER_PIECE_KEY)

  const session = {
    board: createBoardSnapshot(board),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 1 } },
  }

  const destination = planDemoDestination(session)

  // Dropping into column 2 fills the bottom row; the `fullLines?` term makes
  // that placement beat the shallower columns 0 and 1. The row completes either
  // way, so the planner prefers the straight drop over the side-step into it.
  assert.deepEqual(destination, {
    angle: 0,
    column: 2,
    lastTickMove: null,
  })
})

test('demo planner returns null when the active piece cannot be placed', () => {
  const board = new Board(3, 3)
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      board.setCell(row, column, FILLER_PIECE_KEY)
    }
  }

  const session = {
    board: createBoardSnapshot(board),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 1 } },
  }

  assert.equal(planDemoDestination(session), null)
})

test('demo planner prefers the equal-scoring placement with more contacts', () => {
  const board = new Board(4, 3)
  board.setCell(0, 0, FILLER_PIECE_KEY)
  board.setCell(0, 3, FILLER_PIECE_KEY)
  board.setCell(1, 0, FILLER_PIECE_KEY)
  board.setCell(2, 0, FILLER_PIECE_KEY)
  board.setCell(2, 1, FILLER_PIECE_KEY)
  board.setCell(2, 2, FILLER_PIECE_KEY)
  board.setCell(2, 3, FILLER_PIECE_KEY)

  const session = {
    board: createBoardSnapshot(board),
    activePiece: { key: '1Line', angle: 0, origin: { row: 0, column: 1 } },
  }

  const destination = planDemoDestination(session)

  // Columns 1 and 2 both drop onto the full bottom row at the same depth and
  // score. Column 1 lands beside the settled mino at (1,0) for two contacts,
  // while a drop in column 2 can side-step right on the last tick into the
  // column-3 pocket, touching the floor, the side wall, and the mino at (0,3)
  // for three contacts — so the planner steers to column 2 and side-steps right
  // after its hard drop.
  assert.deepEqual(destination, {
    angle: 0,
    column: 2,
    lastTickMove: 'R',
  })
})

test('demo planner counts contacts per mino and prefers settled-mino contacts', () => {
  const board = new Board(5, 3)
  board.setCell(1, 0, FILLER_PIECE_KEY)
  board.setCell(2, 0, FILLER_PIECE_KEY)
  board.setCell(1, 4, FILLER_PIECE_KEY)

  const session = {
    board: createBoardSnapshot(board),
    activePiece: { key: '4Square', angle: 0, origin: { row: 1, column: 1 } },
  }

  const destination = planDemoDestination(session)

  // Columns 1 and 2 settle at the same depth with no score difference. The
  // column-1 2x2 block rests against the two settled minos on its left while
  // the column-2 block touches only one, so the planner prefers column 1 with no
  // side-step.
  assert.deepEqual(destination, {
    angle: 0,
    column: 1,
    lastTickMove: null,
  })
})

test('demo planner prefers non-wall placements when contacts tie', () => {
  const board = new Board(6, 3)
  for (let column = 0; column < 6; column += 1) {
    board.setCell(2, column, FILLER_PIECE_KEY)
  }
  board.setCell(1, 3, FILLER_PIECE_KEY)

  const session = {
    board: createBoardSnapshot(board),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 2 } },
  }

  const destination = planDemoDestination(session)

  // Every column settles on the full bottom row for the same score. Columns 2
  // and 4 touch the extra settled mino at (1,3) for two contacts, matching the
  // wall columns 0 and 5. Because the contacts tie, the planner avoids the
  // wall-touching placements and picks one of columns 2 or 4 at random.
  assert.equal(destination.angle, 0)
  assert.ok(destination.column === 2 || destination.column === 4)
})

// --- Demo last-tick move -----------------------------------------------------

/** A session-like fixture: a board of the given size plus the piece placement. */
function demoSession({ width, height, filled = [], key, angle = 0, row, column }) {
  const rows = Array.from({ length: height }, () => Array(width).fill(0))
  for (const [filledRow, filledColumn] of filled) {
    rows[filledRow][filledColumn] = 1
  }

  return {
    board: createBoardSnapshot(boardFixture(rows)),
    activePiece: { key, angle, origin: { row, column } },
  }
}

test('the demo descent check reports whether the active piece can move down', () => {
  const falling = demoSession({
    width: 3,
    height: 3,
    key: '1Line',
    row: 0,
    column: 1,
  })
  assert.equal(canDemoPieceMoveDown(falling), true)

  const onFloor = demoSession({
    width: 3,
    height: 3,
    key: '1Line',
    row: 2,
    column: 1,
  })
  assert.equal(canDemoPieceMoveDown(onFloor), false)

  const onStack = demoSession({
    width: 3,
    height: 3,
    filled: [[2, 1]],
    key: '1Line',
    row: 1,
    column: 1,
  })
  assert.equal(canDemoPieceMoveDown(onStack), false)
})

test('the last-tick planner stays idle while the piece can still fall', () => {
  const session = demoSession({
    width: 3,
    height: 3,
    key: '1Line',
    row: 0,
    column: 1,
  })

  assert.equal(planDemoLastTickMove(session), null)
})

test('the last-tick planner slides a resting piece onto a deeper ledge', () => {
  const session = demoSession({
    width: 3,
    height: 4,
    filled: [
      [2, 0],
      [3, 0],
    ],
    key: '1Line',
    row: 1,
    column: 0,
  })

  // Column 0 is stacked two rows high, so the piece rests at row 1. Stepping
  // right lets it fall to the floor in column 1, which scores strictly better.
  assert.equal(canDemoPieceMoveDown(session), false)
  assert.deepEqual(planDemoLastTickMove(session), {
    angle: 0,
    column: 1,
    lastTickMove: null,
  })
})

test('the last-tick planner takes the side-step that keeps the piece falling', () => {
  const session = demoSession({
    width: 3,
    height: 4,
    filled: [
      [2, 0],
      [3, 0],
    ],
    key: '1Line',
    row: 1,
    column: 0,
  })

  // Column 0 is stacked two rows high, so the piece rests at row 1. Stepping
  // right lets it fall to the floor in column 1, so that side-step is scored at
  // the deeper landing and wins.
  assert.equal(canDemoPieceMoveDown(session), false)
  assert.deepEqual(planDemoLastTickMove(session), {
    angle: 0,
    column: 1,
    lastTickMove: null,
  })
})

test('the last-tick planner side-steps under a settled mino even without falling', () => {
  const session = demoSession({
    width: 12,
    height: 22,
    filled: [[20, 11]],
    key: '1Line',
    row: 21,
    column: 10,
  })

  // The piece rests on the floor beside a mino one row above the right wall.
  // Stepping right parks it on the floor again (it cannot fall), but the corner
  // placement touches the floor, the side wall, and the settled mino, so it is
  // the better position.
  assert.equal(canDemoPieceMoveDown(session), false)
  assert.deepEqual(planDemoLastTickMove(session), {
    angle: 0,
    column: 11,
    lastTickMove: null,
  })

  const parked = {
    ...session,
    activePiece: { ...session.activePiece, origin: { row: 21, column: 11 } },
  }
  assert.equal(canDemoPieceMoveDown(parked), false)
})

test('the last-tick planner keeps a placement that no side-step improves', () => {
  const session = demoSession({
    width: 3,
    height: 4,
    filled: [0, 1, 2].map((column) => [3, column]),
    key: '1Line',
    row: 2,
    column: 0,
  })

  // The piece already sits in the floor corner; stepping right drops the wall
  // contact, so there is nothing better to move to.
  assert.equal(planDemoLastTickMove(session), null)
})

test('the last-tick planner ignores a resting piece with no legal side-step', () => {
  const session = demoSession({
    width: 3,
    height: 5,
    filled: [0, 2].flatMap((column) =>
      [0, 1, 2, 3, 4].map((row) => [row, column]),
    ),
    key: '1Line',
    row: 4,
    column: 1,
  })

  // The piece sits in a one-wide well: both side walls are solid.
  assert.equal(planDemoLastTickMove(session), null)
})

test('the last-tick planner ignores a side-step that scores worse', () => {
  const session = demoSession({
    width: 4,
    height: 5,
    filled: [[4, 3]],
    key: '4Line',
    angle: 90,
    row: 2,
    column: 2,
  })

  // The vertical bar rests on the floor of column 2. Stepping right is legal once
  // it lands across the ledge, but that covers three holes, so staying scores
  // better.
  assert.equal(canDemoPieceMoveDown(session), false)
  assert.equal(planDemoLastTickMove(session), null)
})

test('the destination planner steers to the column the side-step starts from', () => {
  const board = boardFixture()
  board.setCell(20, 11, FILLER_PIECE_KEY)
  const session = {
    board: createBoardSnapshot(board),
    activePiece: { key: '1Line', angle: 0, origin: { row: 1, column: 6 } },
  }

  // The best placement is on the floor under the settled mino, which is only
  // reachable by dropping in the column beside it and side-stepping right on the
  // last tick — so the destination is that neighbour column, not the far corner,
  // and it reports the side-step for the log to append after its drop.
  assert.deepEqual(planDemoDestination(session), {
    angle: 0,
    column: 10,
    lastTickMove: 'R',
  })
})

test('the destination planner prefers the placement that needs no side-step', () => {
  const session = demoSession({
    width: 3,
    height: 2,
    key: '1Line',
    row: 0,
    column: 1,
  })

  const destination = planDemoDestination(session)

  // Both floor corners score identically with or without a side-step, so the
  // planner must never pick the middle column (which would only reach a corner
  // by side-stepping) — it steers straight at a corner instead.
  assert.equal(destination.angle, 0)
  assert.ok(destination.column === 0 || destination.column === 2)
})

test('a taken side-step ends the last-tick loop', () => {
  const session = demoSession({
    width: 12,
    height: 22,
    filled: [[20, 11]],
    key: '1Line',
    row: 21,
    column: 10,
  })

  assert.deepEqual(planDemoLastTickMove(session), {
    angle: 0,
    column: 11,
    lastTickMove: null,
  })

  // After the side-step the piece is in the better placement and cannot be
  // improved again, so the repeat-on-every-last-tick loop ends there.
  const stepped = {
    ...session,
    activePiece: { ...session.activePiece, origin: { row: 21, column: 11 } },
  }
  assert.equal(planDemoLastTickMove(stepped), null)
})

/** Runs `fn` with `Math.random` pinned to `value`, restoring it afterwards. */
function withFixedRandom(value, fn) {
  const original = Math.random
  Math.random = () => value
  try {
    return fn()
  } finally {
    Math.random = original
  }
}

/** A minimal demo-engine input built from a demo fixture. */
function demoInput({
  width,
  height,
  filled = [],
  key,
  angle = 0,
  row = 1,
  column = 0,
}) {
  const board = Array.from({ length: height }, () => Array(width).fill(0))
  for (const [filledRow, filledColumn] of filled) {
    board[filledRow][filledColumn] = 1
  }

  const definition = PIECES_BY_KEY[key]
  const turns =
    definition.rotationMode === 'none'
      ? 0
      : definition.rotationMode === 'half'
        ? 1
        : 3

  const orientations = []
  const seen = new Set()
  let currentAngle = angle

  for (let turn = 0; turn <= turns; turn += 1) {
    const cells = getOccupiedOffsets(
      definition.offsets,
      currentAngle,
      definition.rotationMode,
    ).map((offset) => ({ row: offset.y, column: offset.x }))
    const signature = cells
      .map((cell) => `${cell.row},${cell.column}`)
      .sort()
      .join(';')
    if (!seen.has(signature)) {
      seen.add(signature)
      orientations.push(cells)
    }
    // The game rotates clockwise by -90 and normalizes for the piece mode.
    currentAngle = normalizeAngle(currentAngle - 90, definition.rotationMode)
  }

  return { board, piece: orientations, position: { row, column } }
}

/** Builds a demo board from ASCII rows: `#` occupied, `.` free. */
function boardFromAscii(rows) {
  return rows.map((row) =>
    [...row].map((cell) => (cell === '#' ? 1 : 0)),
  )
}

/** Calls an engine with the three minimal inputs. */
function planWith(engine, input) {
  return engine.plan(input.board, input.piece, input.position)
}

/** True when every character of `log` is a demo action code. */
function actionAlphabetOnly(log) {
  return [...log].every((code) => isDemoAction(code))
}

test('the demo action alphabet excludes ticks', () => {
  assert.deepEqual(Object.values(DEMO_ACTION_CODES).sort(), [
    'A',
    'C',
    'H',
    'L',
    'R',
  ])
  for (const code of ['L', 'R', 'C', 'A', 'H']) {
    assert.equal(isDemoAction(code), true)
  }
  for (const code of ['T', 'X', '', 'l']) {
    assert.equal(isDemoAction(code), false)
  }
})

test('the demo alphabet is the session alphabet minus ticks', () => {
  const sessionCodes = new Set(Object.values(SESSION_ACTIONS))
  const demoCodes = Object.values(DEMO_ACTION_CODES)

  assert.equal(demoCodes.length, sessionCodes.size - 1)
  for (const code of demoCodes) {
    assert.equal(sessionCodes.has(code), true)
  }
  assert.equal(demoCodes.includes(SESSION_ACTIONS.tick), false)
  assert.equal(isDemoAction(SESSION_ACTIONS.tick), false)
})

test('the engine input orientation order matches repeated clockwise rotations', () => {
  const sortCells = (list) =>
    [...list]
      .map((cell) => `${cell.row},${cell.column}`)
      .sort()
      .join(';')

  for (const piece of PIECE_CATALOG) {
    const game = createGame(() => piece.id, `game-orient-${piece.id}`)
    let session = createSession(
      game,
      `session-orient-${piece.id}`,
      'user-orient',
    )
    const input = createDemoEngineInput(session)

    for (let index = 0; index < input.piece.length; index += 1) {
      const current = getOccupiedOffsets(
        piece.offsets,
        session.activePiece.angle,
        piece.rotationMode,
      ).map((offset) => ({ row: offset.y, column: offset.x }))

      assert.equal(
        sortCells(input.piece[index]),
        sortCells(current),
        `${piece.key} orientation ${index}`,
      )

      session = gameSessionEngine.rotate(session, 'clockwise')
    }
  }
})

test('demoLandingRow finds the resting row of a dropped piece', () => {
  const input = demoInput({ width: 3, height: 3, key: '1Line', column: 1 })
  assert.equal(demoLandingRow(input.board, input.piece[0], 1), 2)

  const sealed = demoInput({
    width: 3,
    height: 3,
    filled: [[0, 1]],
    key: '1Line',
    column: 1,
  })
  assert.equal(demoLandingRow(sealed.board, sealed.piece[0], 1), null)
})

test('actionsToward turns, moves, and hard-drops', () => {
  const position = { row: 1, column: 5 }

  assert.equal(actionsToward(2, position, 2), 'CCLLLH')
  assert.equal(actionsToward(0, position, 7), 'RRH')
  assert.equal(actionsToward(1, position, 5), 'CH')
})

test('the authored-plan adapter copies its inputs before planning', () => {
  const board = [
    [0, 0],
    [0, 0],
  ]
  const piece = [
    [{ row: 0, column: 0 }],
  ]
  const position = { row: 0, column: 0 }
  const plan = adaptAuthoredPlan((mutableBoard, mutablePiece, mutablePosition) => {
    mutableBoard[0][0] = 1
    mutablePiece[0][0].row = 5
    mutablePosition.row = 5
    mutablePosition.column = 5
    return 'H'
  })

  assert.equal(plan(board, piece, position), 'H')
  assert.deepEqual(board, [
    [0, 0],
    [0, 0],
  ])
  assert.deepEqual(piece, [[{ row: 0, column: 0 }]])
  assert.deepEqual(position, { row: 0, column: 0 })
})

test('the authored-plan adapter keeps only demo action codes', () => {
  const board = [[0]]
  const piece = [[{ row: 0, column: 0 }]]
  const position = { row: 0, column: 0 }
  const adapt = (result) => adaptAuthoredPlan(() => result)

  assert.equal(adapt('LLXH!')(board, piece, position), 'LLH')
  assert.equal(adapt('RHHLC')(board, piece, position), 'RHL')
  assert.equal(adapt('CLRHR')(board, piece, position), 'CLRHR')
  assert.equal(adapt('HC')(board, piece, position), 'HC')
  assert.equal(adapt('HCA')(board, piece, position), 'HC')
})

test('the authored-plan adapter returns the empty log for a non-string result', () => {
  const plan = adaptAuthoredPlan(() => 42)

  assert.equal(plan([[0]], [[{ row: 0, column: 0 }]], { row: 0, column: 0 }), '')
})

test('the authored-plan adapter returns the empty log when the plan throws', () => {
  const plan = adaptAuthoredPlan(() => {
    throw new Error('broken')
  })

  assert.equal(plan([[0]], [[{ row: 0, column: 0 }]], { row: 0, column: 0 }), '')
})

test('the demo engine registry resolves the built-in engines', () => {
  assert.equal(DEFAULT_DEMO_ENGINE_ID, 'pentix')
  assert.equal(getDemoEngine(), pentixDemoEngine)
  assert.equal(getDemoEngine('pentix'), pentixDemoEngine)
  assert.equal(getDemoEngine('delphi5'), delphi5DemoEngine)
  assert.equal(getDemoEngine('random'), randomDemoEngine)
  assert.deepEqual(
    demoEngineRegistry.list().map((engine) => engine.id),
    expectedDemoEngineIds,
  )
  assert.equal(delphi5DemoEngine.name, 'Delphi 5')
  assert.equal(randomDemoEngine.name, 'Random')
  assert.equal(
    chatGpt6LunaExtraHighDemoEngine.name,
    'Chat GPT 6 Luna Extra High',
  )
  assert.equal(delphi5DemoEngine.provider, 'Classic')
  assert.equal(randomDemoEngine.provider, 'Classic')
  assert.equal(gemini4ArgonHighDemoEngine.provider, 'Google')
  assert.equal(qwen4MaxXhighDemoEngine.provider, 'Alibaba')
})

test('the demo engine registry summarizes engines for the UI', () => {
  const summaries = demoEngineRegistry.summaries()

  assert.deepEqual(
    summaries.map((summary) => summary.id),
    expectedDemoEngineIds,
  )
  for (const summary of summaries) {
    assert.ok(summary.name.length > 0)
    assert.ok(summary.description.trim().length > 0)
    assert.ok(summary.provider.trim().length > 0)
    assert.equal('plan' in summary, false)
  }
})

test('the built-in catalog holds the sixteen expected engines', () => {
  assert.equal(expectedDemoEngineIds.length, 16)
  assert.equal(builtInDemoEngines.length, 16)
  assert.equal(expectedDemoEngineIds.includes('qwen-4-max'), false)
  assert.equal(expectedDemoEngineIds.includes('qwen-4-max-xhigh'), true)
  assert.equal(demoEngineAvailableIds().includes('delphi5'), true)
  assert.equal(demoEngineAvailableIds().includes('pentix'), false)
  assert.equal(demoEngineAvailableIds().includes('random'), false)
  assert.equal(isSelectableDemoEngineId('gemini-4-argon-high'), true)
  assert.equal(isSelectableDemoEngineId('delphi5'), true)
  assert.equal(isSelectableDemoEngineId('pentix'), false)
})

test('the new engines expose their id, name, provider, and a legal plan', () => {
  const input = demoInput({
    width: 12,
    height: 22,
    filled: [],
    key: '4T',
    row: 1,
    column: 5,
  })
  const expected = new Map([
    [
      'gemini-4-argon-high',
      ['gemini-4-argon-high', 'Gemini 4 Argon High', 'Google'],
    ],
    ['glm-5-3-max', ['glm-5-3-max', 'GLM-5.3 Max', 'Zhipu AI']],
    [
      'kimi-k3-1-pro-max',
      ['kimi-k3-1-pro-max', 'Kimi K3.1 Pro Max', 'Moonshot AI'],
    ],
    [
      'mimo-v2-6-pro-max',
      ['mimo-v2-6-pro-max', 'MiMo-V2.6-Pro Max', 'Xiaomi'],
    ],
    [
      'minimax-m4-xhigh',
      ['minimax-m4-xhigh', 'MiniMax M4 XHigh', 'MiniMax'],
    ],
    [
      'qwen-4-max-xhigh',
      ['qwen-4-max-xhigh', 'Qwen 4 Max XHigh', 'Alibaba'],
    ],
  ])

  for (const engine of [
    gemini4ArgonHighDemoEngine,
    glm53MaxDemoEngine,
    kimiK31ProMaxDemoEngine,
    mimoV26ProMaxDemoEngine,
    minimaxM4XhighDemoEngine,
    qwen4MaxXhighDemoEngine,
  ]) {
    assert.deepEqual(
      [engine.id, engine.name, engine.provider],
      expected.get(engine.id),
    )
    const log = planWith(engine, input)
    assert.equal(actionAlphabetOnly(log), true, engine.id)
  }
})

test('the pentix engine is the default and plans a legal log', () => {
  assert.deepEqual(
    [pentixDemoEngine.id, pentixDemoEngine.name, pentixDemoEngine.provider],
    ['pentix', 'Pentix', 'Pentix'],
  )
  const board = boardFromAscii([
    '....',
    '....',
    '....',
    '....',
  ])
  const piece = [[{ row: 0, column: 0 }]]
  const log = pentixDemoEngine.plan(board, piece, { row: 1, column: 0 })

  assert.equal(actionAlphabetOnly(log), true)
  assert.match(log, /H[LRCA]?$|[LRCA]$/)
  assert.equal(log.includes('T'), false)
})

test('the pentix engine enters a pocket with a last-tick action', () => {
  const board = boardFromAscii([
    '....',
    '....',
    '.#..',
    '....',
  ])
  const piece = [[{ row: 0, column: 0 }]]
  const log = pentixDemoEngine.plan(board, piece, { row: 1, column: 0 })

  assert.equal(log, 'HR')
})

test('the pentix engine fills a side hole with a final action', () => {
  const board = boardFromAscii([
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '...........#',
    '.........###',
    '.........###',
    '..........##',
    '..###....###',
    '..##....####',
    '..###...#.##',
    '.####...####',
    '.#####.#####',
  ])
  const fixture = demoInput({
    width: 12,
    height: 22,
    key: '5RMir',
    row: 1,
    column: 6,
  })
  const log = pentixDemoEngine.plan(board, fixture.piece, fixture.position)

  assert.equal(log, 'LLLLRLRLRLRRRRRALL')
  assert.equal(actionAlphabetOnly(log), true)

  const game = createGame(createSelector([28, 28]))
  const boardState = new Board(12, 22)
  for (let row = 0; row < board.length; row += 1) {
    for (let column = 0; column < board[row].length; column += 1) {
      if (board[row][column] === 1) {
        boardState.setCell(row, column, FILLER_PIECE_KEY)
      }
    }
  }
  const session = sessionFixture({
    board: boardState,
    gameId: game.id,
    activePiece: {
      key: '5RMir',
      angle: 0,
      origin: { row: 1, column: 6 },
    },
    nextPieceKey: '5RMir',
    nextPieceIndex: 1,
  })
  let playback = playbackWithLog(
    game,
    session,
    demoPlaybackEngine('pentix', () => ''),
    log,
  )
  for (let step = 0; step < 100 && playback.session.statistics.blocks === 0; step += 1) {
    playback = advanceDemoPlayback(playback)
  }

  assert.equal(playback.session.statistics.blocks, 1)
  const occupied = occupiedCells(playback.session.board)
  for (const [row, column] of [
    [17, 5],
    [18, 4],
    [18, 5],
    [19, 5],
    [20, 5],
  ]) {
    assert.equal(
      occupied.some((cell) => cell.row === row && cell.column === column),
      true,
    )
  }
})

test('the pentix engine keeps the gap-free top placement over rightmost or clear moves', () => {
  const board = boardFromAscii([
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '.....###....',
    '.##.#####...',
    '.########...',
    '#########...',
    '#########...',
    '#########.##',
    '#########.##',
    '#.##########',
    '##########.#',
    '####.######.',
    '####.#######',
    '#######.####',
  ])
  const fixture = demoInput({
    width: 12,
    height: 22,
    key: '5LMir',
    row: 1,
    column: 6,
  })
  const log = pentixDemoEngine.plan(board, fixture.piece, fixture.position)

  assert.equal(log, 'RCCH')
  assert.equal(actionAlphabetOnly(log), true)

  const game = createGame(createSelector([18, 18]))
  const boardState = new Board(12, 22)
  for (let row = 0; row < board.length; row += 1) {
    for (let column = 0; column < board[row].length; column += 1) {
      if (board[row][column] === 1) {
        boardState.setCell(row, column, FILLER_PIECE_KEY)
      }
    }
  }
  const session = sessionFixture({
    board: boardState,
    gameId: game.id,
    activePiece: {
      key: '5LMir',
      angle: 0,
      origin: { row: 1, column: 6 },
    },
    nextPieceKey: '5LMir',
    nextPieceIndex: 1,
  })
  let playback = playbackWithLog(
    game,
    session,
    demoPlaybackEngine('pentix', () => ''),
    log,
  )
  for (let step = 0; step < 100 && playback.session.statistics.blocks === 0; step += 1) {
    playback = advanceDemoPlayback(playback)
  }

  assert.equal(playback.session.statistics.blocks, 1)
  const occupied = occupiedCells(playback.session.board)
  for (const [row, column] of [
    [9, 5],
    [9, 6],
    [9, 7],
    [9, 8],
    [10, 8],
  ]) {
    assert.equal(
      occupied.some((cell) => cell.row === row && cell.column === column),
      true,
    )
  }
})

test('the pentix engine prefers fewer new holes in branch 7', () => {
  const board = boardFromAscii([
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '............',
    '....##...###',
    '.....#..####',
    '....###.####',
    '###.###.####',
    '#.##########',
  ])
  const fixture = demoInput({
    width: 12,
    height: 22,
    key: '5W',
    row: 1,
    column: 6,
  })
  const log = pentixDemoEngine.plan(board, fixture.piece, fixture.position)

  assert.equal(log, 'LLLLAH')
  assert.equal(actionAlphabetOnly(log), true)

  const game = createGame(createSelector([15, 15]))
  const boardState = new Board(12, 22)
  for (let row = 0; row < board.length; row += 1) {
    for (let column = 0; column < board[row].length; column += 1) {
      if (board[row][column] === 1) {
        boardState.setCell(row, column, FILLER_PIECE_KEY)
      }
    }
  }
  const session = sessionFixture({
    board: boardState,
    gameId: game.id,
    activePiece: {
      key: '5W',
      angle: 0,
      origin: { row: 1, column: 6 },
    },
    nextPieceKey: '5W',
    nextPieceIndex: 1,
  })
  let playback = playbackWithLog(
    game,
    session,
    demoPlaybackEngine('pentix', () => ''),
    log,
  )
  for (let step = 0; step < 100 && playback.session.statistics.blocks === 0; step += 1) {
    playback = advanceDemoPlayback(playback)
  }

  assert.equal(playback.session.statistics.blocks, 1)
  const occupied = occupiedCells(playback.session.board)
  for (const [row, column] of [
    [18, 1],
    [18, 2],
    [19, 2],
    [19, 3],
    [20, 3],
  ]) {
    assert.equal(
      occupied.some((cell) => cell.row === row && cell.column === column),
      true,
    )
  }
})

test('the pentix engine takes a clear in branch 2', () => {
  const board = boardFromAscii(['...', '...', '.##'])
  const piece = [[{ row: 0, column: 0 }]]
  const log = pentixDemoEngine.plan(board, piece, { row: 1, column: 0 })

  assert.equal(log, 'H')
})

test('the pentix engine takes a three-mino clear in branch 2', () => {
  const board = boardFromAscii(['.....', '.....', '##...'])
  const piece = [
    [
      { row: 0, column: 0 },
      { row: 0, column: 1 },
      { row: 0, column: 2 },
    ],
  ]
  const log = pentixDemoEngine.plan(board, piece, { row: 1, column: 2 })

  assert.equal(log, 'H')
})

test('the pentix engine takes a one-row clear in branch 3', () => {
  const board = boardFromAscii(['......', '......', '......', '#####.'])
  const piece = [
    [
      { row: 0, column: 0 },
      { row: 1, column: 0 },
      { row: 2, column: 0 },
      { row: 3, column: 0 },
    ],
  ]
  const log = pentixDemoEngine.plan(board, piece, { row: 0, column: 5 })

  assert.equal(log, 'H')
})

test('the pentix engine prefers the fewest holes in the last branch', () => {
  const board = boardFromAscii(['....', '....', '....', '#...'])
  const piece = [
    [
      { row: 0, column: 0 },
      { row: 0, column: 1 },
      { row: 0, column: 2 },
      { row: 1, column: 0 },
    ],
  ]
  const log = pentixDemoEngine.plan(board, piece, { row: 1, column: 0 })

  assert.equal(log, 'RH')
})

test('an empty board ends at the hard drop', () => {
  const input = demoInput({
    width: 4,
    height: 4,
    key: '1Line',
    row: 1,
    column: 1,
  })

  const log = withFixedRandom(0.9, () => planWith(pentixDemoEngine, input))

  assert.match(log, /H$/)
})

test('the pentix engine breaks a full tie with its random source', () => {
  const input = demoInput({
    width: 4,
    height: 4,
    key: '1Line',
    row: 1,
    column: 1,
  })

  const first = withFixedRandom(0, () => planWith(pentixDemoEngine, input))
  const second = withFixedRandom(0.5, () => planWith(pentixDemoEngine, input))

  assert.notEqual(first, second)
})

/** One candidate metric row for comparator tests. */
function metrics(overrides = {}) {
  return {
    clearedLineCount: 1,
    holeCount: 0,
    newHoleCount: 0,
    deepWellCellCount: 0,
    shallowWellCount: 0,
    gapCount: 0,
    gapDecreaseCount: 0,
    newGapCount: 0,
    
    holeStackCount: 0,
    pieceDensityCount: 0,
    pieceTopRow: 3,
    pieceBottomRow: 3,
    clearedTopRow: 2,
    ...overrides,
  }
}

test('the sub-branch list has the ten ordered entries', () => {
  assert.deepEqual(
    PENTIX_SUB_BRANCHES.map((branch) => branch.id),
    [
      'gapDecrease',
      'newHole',
      'newGap',
      'clearedLines',
      'shallowWell',
      'density',
      'lowestPiece',
      'holeStack',
      'clearedTop',
      'random',
    ],
  )
})

test('a larger gap decrease count wins the first sub-branch', () => {
  const moreDecrease = metrics({ gapDecreaseCount: 2, newGapCount: -2 })
  const lessDecrease = metrics({ gapDecreaseCount: 1, newGapCount: -1 })

  assert.ok(
    comparePentixSubBranch('gapDecrease', moreDecrease, lessDecrease) < 0,
  )
})

test('a smaller new hole count wins the second sub-branch', () => {
  const fewer = metrics({ newHoleCount: -1 })
  const more = metrics({ newHoleCount: 1 })

  assert.ok(comparePentixSubBranch('newHole', fewer, more) < 0)
})

test('a smaller new gap count wins the third sub-branch', () => {
  const fewer = metrics({ newGapCount: 0 })
  const more = metrics({ newGapCount: 2 })

  assert.ok(comparePentixSubBranch('newGap', fewer, more) < 0)
})

test('a larger clear count wins the fourth sub-branch', () => {
  const more = metrics({ clearedLineCount: 3 })
  const fewer = metrics({ clearedLineCount: 1 })

  assert.ok(comparePentixSubBranch('clearedLines', more, fewer) < 0)
})

test('a smaller shallow well count wins the fifth sub-branch', () => {
  const fewer = metrics({ shallowWellCount: 1 })
  const more = metrics({ shallowWellCount: 2 })

  assert.ok(comparePentixSubBranch('shallowWell', fewer, more) < 0)
})

test('a larger density wins the density sub-branch', () => {
  const denser = metrics({ pieceDensityCount: 12 })
  const lighter = metrics({ pieceDensityCount: 9 })

  assert.ok(comparePentixSubBranch('density', denser, lighter) < 0)
})

test('a lower piece bottom breaks a piece top tie', () => {
  const lower = metrics({ pieceTopRow: 3, pieceBottomRow: 5 })
  const higher = metrics({ pieceTopRow: 3, pieceBottomRow: 4 })

  assert.ok(comparePentixSubBranch('lowestPiece', lower, higher) < 0)
})

test('a smaller hole stack wins the hole stack sub-branch', () => {
  const fewer = metrics({ holeStackCount: 2 })
  const more = metrics({ holeStackCount: 5 })

  assert.ok(comparePentixSubBranch('holeStack', fewer, more) < 0)
})

test('a higher cleared row wins the cleared row sub-branch', () => {
  const higher = metrics({ clearedTopRow: 1 })
  const lower = metrics({ clearedTopRow: 3 })

  assert.ok(comparePentixSubBranch('clearedTop', higher, lower) < 0)
})

test('the random sub-branch always ties', () => {
  const left = metrics({ pieceDensityCount: 1 })
  const right = metrics({ pieceDensityCount: 9 })

  assert.equal(comparePentixSubBranch('random', left, right), 0)
})

test('ranking applies the sub-branches in order and honors skips', () => {
  const first = { id: 'first', metrics: metrics({ pieceTopRow: 8 }) }
  const second = { id: 'second', metrics: metrics({ pieceTopRow: 9 }) }

  assert.deepEqual(
    rankPentixCandidates([first, second], []).map((entry) => entry.id),
    ['second'],
  )
  assert.deepEqual(
    rankPentixCandidates([first, second], ['lowestPiece']).map(
      (entry) => entry.id,
    ),
    ['first', 'second'],
  )
})

test('an open well counts its deep well cells as gaps', () => {
  const depthThree = boardFromAscii(['#.#', '#.#', '#.#'])
  const depthSix = boardFromAscii([
    '#.#',
    '#.#',
    '#.#',
    '#.#',
    '#.#',
    '#.#',
  ])

  const three = scorePentixCandidate(depthThree, [])
  const six = scorePentixCandidate(depthSix, [])

  assert.equal(three.holeCount, 0)
  assert.equal(three.deepWellCellCount, 1)
  assert.equal(three.gapCount, 1)
  assert.equal(six.deepWellCellCount, 4)
  assert.equal(six.gapCount, 4)
})

test('a well at the board edge counts the border as a wall', () => {
  const board = boardFromAscii(['.##', '.##', '.##'])

  const scored = scorePentixCandidate(board, [])

  assert.equal(scored.holeCount, 0)
  assert.equal(scored.deepWellCellCount, 1)
  assert.equal(scored.gapCount, 1)
})

test('covering an open well adds holes and removes deep well cells', () => {
  const board = boardFromAscii(['##.#', '#.##', '#.##'])

  const scored = scorePentixCandidate(board, [])

  assert.equal(scored.holeCount, 2)
  assert.equal(scored.deepWellCellCount, 0)
  assert.equal(scored.gapCount, 2)
})

test('a cell can count as both a hole and a deep well cell', () => {
  const board = boardFromAscii([
    '##.#',
    '#.##',
    '#.##',
    '#.##',
    '#.##',
    '#.##',
  ])

  const scored = scorePentixCandidate(board, [])

  assert.equal(scored.holeCount, 5)
  assert.equal(scored.deepWellCellCount, 2)
  assert.equal(scored.gapCount, 7)
})

test('a run of one or two well cells is not a deep well', () => {
  const single = scorePentixCandidate(boardFromAscii(['#.#']), [])
  const shallow = scorePentixCandidate(boardFromAscii(['#.#', '#.#']), [])

  assert.equal(single.shallowWellCount, 0)
  assert.equal(single.deepWellCellCount, 0)
  assert.equal(single.gapCount, 0)
  assert.equal(shallow.shallowWellCount, 1)
  assert.equal(shallow.deepWellCellCount, 0)
  assert.equal(shallow.gapCount, 0)
})

test('a run of four well cells is one deep well of two cells', () => {
  // #.#
  // #.#
  // #.#
  // #.#
  const scored = scorePentixCandidate(
    boardFromAscii(['#.#', '#.#', '#.#', '#.#']),
    [],
  )

  assert.equal(scored.shallowWellCount, 0)
  assert.equal(scored.deepWellCellCount, 2)
  assert.equal(scored.gapCount, 2)
})

test('a fill lowers the gap count by one', () => {
  const board = boardFromAscii(['#.#', '#.#', '#.#'])
  const scored = scorePentixCandidate(board, [{ row: 2, column: 1 }])

  assert.equal(scored.gapDecreaseCount, 1)
  assert.equal(scored.newGapCount, -1)
  assert.equal(scored.gapCount, 0)
})

test('a clear lowers the gap count by the hole count', () => {
  const board = boardFromAscii(['###', '...', '###'])
  const scored = scorePentixCandidate(board, [
    { row: 1, column: 0 },
    { row: 1, column: 1 },
    { row: 1, column: 2 },
  ])

  assert.equal(scored.clearedLineCount, 3)
  assert.equal(scored.gapDecreaseCount, 3)
  assert.equal(scored.newGapCount, -3)
})

test('a new cell above an empty column raises the gap count', () => {
  const board = boardFromAscii(['...', '...', '...'])
  const scored = scorePentixCandidate(board, [{ row: 0, column: 0 }])

  assert.equal(scored.gapDecreaseCount, -2)
  assert.equal(scored.newGapCount, 2)
  assert.equal(scored.newHoleCount, 2)
})

test('a deep well that becomes a hole keeps the net gap change zero', () => {
  const board = boardFromAscii(['#.#.', '#.#.', '#.#.'])
  const scored = scorePentixCandidate(board, [{ row: 1, column: 1 }])

  assert.equal(scored.gapDecreaseCount, 0)
  assert.equal(scored.newGapCount, 0)
  assert.equal(scored.gapCount, 2)
})

test('a smaller shallow well count breaks a branch 5 ranking tie', () => {
  const first = {
    id: 'first',
    metrics: metrics({
      clearedLineCount: 0,
      clearedTopRow: 4,
      gapDecreaseCount: 1,
      newGapCount: -1,
      shallowWellCount: 2,
      pieceDensityCount: 5,
    }),
  }
  const second = {
    id: 'second',
    metrics: metrics({
      clearedLineCount: 0,
      clearedTopRow: 4,
      gapDecreaseCount: 1,
      newGapCount: -1,
      shallowWellCount: 1,
      pieceDensityCount: 5,
    }),
  }

  assert.deepEqual(
    rankPentixCandidates([first, second], [
      'newGap',
      'clearedLines',
      'clearedTop',
    ]).map((entry) => entry.id),
    ['second'],
  )
})

test('the branch 5 skip list ties the constant metrics', () => {
  const first = {
    id: 'first',
    metrics: metrics({
      clearedLineCount: 0,
      clearedTopRow: 10,
      newGapCount: -1,
      gapDecreaseCount: 1,
    }),
  }
  const second = {
    id: 'second',
    metrics: metrics({
      clearedLineCount: 2,
      clearedTopRow: 2,
      newGapCount: -1,
      gapDecreaseCount: 1,
    }),
  }

  assert.deepEqual(
    rankPentixCandidates([first, second], []).map((entry) => entry.id),
    ['second'],
  )
  assert.deepEqual(
    rankPentixCandidates([first, second], [
      'newGap',
      'clearedLines',
      'clearedTop',
    ]).map((entry) => entry.id),
    ['first', 'second'],
  )
})

test('the branch 6 skip list ties the cleared line metrics', () => {
  const first = {
    id: 'first',
    metrics: metrics({ clearedLineCount: 0, clearedTopRow: 10 }),
  }
  const second = {
    id: 'second',
    metrics: metrics({ clearedLineCount: 2, clearedTopRow: 2 }),
  }

  assert.deepEqual(
    rankPentixCandidates([first, second], []).map((entry) => entry.id),
    ['second'],
  )
  assert.deepEqual(
    rankPentixCandidates([first, second], ['clearedLines', 'clearedTop']).map(
      (entry) => entry.id,
    ),
    ['first', 'second'],
  )
})

test('the density counts a removed piece cell as fully surrounded', () => {
  const board = boardFromAscii(['###.', '..##', '..##', '###.'])
  const clearing = scorePentixCandidate(board, [{ row: 3, column: 3 }])
  const floating = scorePentixCandidate(board, [{ row: 0, column: 0 }])

  assert.equal(clearing.clearedLineCount, 1)
  assert.equal(clearing.pieceDensityCount, 4)
  assert.ok(clearing.pieceDensityCount > floating.pieceDensityCount)
})

test('the pentix engine returns no actions on a blocked board', () => {
  const board = boardFromAscii(['#'])
  const piece = [[{ row: 0, column: 0 }]]

  assert.equal(pentixDemoEngine.plan(board, piece, { row: 0, column: 0 }), '')
})

test('the pentix engine leaves its inputs unchanged', () => {
  const board = boardFromAscii([
    '....',
    '....',
    '.#..',
    '....',
  ])
  const piece = [[{ row: 0, column: 0 }]]
  const position = { row: 1, column: 0 }
  const before = JSON.stringify({ board, piece, position })

  pentixDemoEngine.plan(board, piece, position)

  assert.equal(JSON.stringify({ board, piece, position }), before)
})

test('the default selection fills one engine per provider first', () => {
  const ids = defaultDemoEngineIds()
  const engines = ids.map((id) => getDemoEngine(id))

  assert.equal(ids.length, DEFAULT_DEMO_ENGINE_COUNT)
  assert.equal(ids.includes('pentix'), false)
  assert.equal(ids.includes('random'), false)
  assert.equal(new Set(engines.map((engine) => engine.provider)).size, 4)
  assert.deepEqual(ids, [
    'delphi5',
    'claude-opus-5-5-extra',
    'deepseek-v4-flash-1107-max',
    'glm-5-3-flash-extra',
  ])
})

test('the stored selection is normalized before use', () => {
  assert.deepEqual(
    normalizeDemoEngineIds({
      game: { demoEngines: ['missing-engine', 'gemini-4-argon-high'] },
    }),
    ['gemini-4-argon-high'],
  )
  assert.deepEqual(
    normalizeDemoEngineIds({
      game: {
        demoEngines: [
          'kimi-k3-1-pro-max',
          'gemini-4-argon-high',
          'kimi-k3-1-pro-max',
        ],
      },
    }),
    ['kimi-k3-1-pro-max', 'gemini-4-argon-high'],
  )
  assert.deepEqual(
    normalizeDemoEngineIds({ game: { demoEngines: [] } }),
    [],
  )
  assert.deepEqual(
    normalizeDemoEngineIds({ game: {} }),
    defaultDemoEngineIds(),
  )
  assert.deepEqual(
    normalizeDemoEngineIds({
      game: { demoEngines: ['pentix', 'random', 'glm-5-3-max', 'delphi5'] },
    }),
    ['glm-5-3-max', 'delphi5'],
  )
  const twelve = demoEngineAvailableIds().slice(0, 12)
  assert.deepEqual(
    normalizeDemoEngineIds({ game: { demoEngines: twelve } }),
    twelve,
  )
  const thirteen = [
    ...demoEngineAvailableIds(),
    ...demoEngineAvailableIds(),
  ]
  assert.equal(normalizeDemoEngineIds({ game: { demoEngines: thirteen } }).length, 12)
})

test('the demo engine registry rejects an unknown engine id', () => {
  assert.throws(
    () => getDemoEngine('missing'),
    /Unknown demo engine 'missing'\./,
  )
})

test('the demo engine registry rejects a duplicate id', () => {
  const registry = new DemoEngineRegistry()
  registry.register(delphi5DemoEngine)

  assert.throws(
    () => registry.register(delphi5DemoEngine),
    /Demo engine 'delphi5' is already registered\./,
  )
  assert.equal(registry.get('delphi5'), delphi5DemoEngine)
})

test('the demo engine registry rejects an engine without the required shape', () => {
  const registry = new DemoEngineRegistry()
  const validEngine = {
    id: 'valid-engine',
    name: 'Valid engine',
    description: 'A valid engine.',
    provider: 'Test provider',
    plan: () => '',
  }
  registry.register(validEngine)

  const candidates = [
    { engine: { ...validEngine, id: 'Not-Kebab' }, error: /lowercase kebab-case/ },
    { engine: { ...validEngine, name: '   ' }, error: /non-empty name/ },
    { engine: { ...validEngine, description: '' }, error: /non-empty description/ },
    { engine: { ...validEngine, provider: '   ' }, error: /non-empty provider/ },
    { engine: { ...validEngine, plan: undefined }, error: /plan function/ },
  ]

  for (const { engine, error } of candidates) {
    assert.throws(() => registry.register(engine), error)
  }
  assert.equal(registry.get('valid-engine'), validEngine)
})

test('every built-in engine module follows the five-export convention', () => {
  assert.deepEqual(
    builtInDemoEngines.map((engine) => engine.id),
    expectedDemoEngineIds,
  )

  for (const engine of builtInDemoEngines) {
    assert.equal(typeof engine.id, 'string')
    assert.ok(engine.id.length > 0)
    assert.ok(engine.name.length > 0)
    assert.ok(engine.description.trim().length > 0)
    assert.ok(engine.provider.trim().length > 0)
    assert.equal(typeof engine.plan, 'function')
  }
})

test('demo engine modules follow the <engine-id>-demo-engine.ts name', () => {
  const engineDirectory = new URL(
    '../packages/pentix-core/src/demo-engines/',
    import.meta.url,
  )
  const engineModules = readdirSync(engineDirectory)
    .filter((name) => name.endsWith('.ts') && name !== 'index.ts')
    .sort()

  assert.deepEqual(
    engineModules,
    expectedDemoEngineIds.map((id) => `${id}-demo-engine.ts`).sort(),
  )
  for (const name of engineModules) {
    assert.match(name, /^[a-z0-9]+(?:-[a-z0-9]+)*-demo-engine\.ts$/)
  }
  for (const engine of builtInDemoEngines) {
    assert.ok(engineModules.includes(`${engine.id}-demo-engine.ts`))
  }
})

test('every registered engine plans a legal log without mutating its input', () => {
  const input = demoInput({
    width: 12,
    height: 22,
    filled: [
      [21, 0],
      [21, 1],
      [20, 1],
      [21, 4],
      [20, 4],
      [19, 4],
      [21, 7],
      [20, 7],
      [21, 8],
      [21, 9],
    ],
    key: '4T',
    row: 1,
    column: 5,
  })
  const boardBefore = JSON.stringify(input.board)
  const pieceBefore = JSON.stringify(input.piece)
  const positionBefore = JSON.stringify(input.position)

  for (const engine of demoEngineRegistry.list()) {
    const log = planWith(engine, input)

    assert.equal(actionAlphabetOnly(log), true, engine.id)
    assert.equal(log.includes('T'), false, engine.id)
    const afterDrop = log.indexOf('H')
    if (afterDrop >= 0) {
      assert.ok(
        log.slice(afterDrop + 1).length <= 1,
        `${engine.id} emits more than one action after the drop`,
      )
      assert.equal(/^[LRCA]?$/.test(log.slice(afterDrop + 1)), true, engine.id)
    }
    assert.equal(JSON.stringify(input.board), boardBefore, engine.id)
    assert.equal(JSON.stringify(input.piece), pieceBefore, engine.id)
    assert.equal(JSON.stringify(input.position), positionBefore, engine.id)
  }
})

test('the Chat GPT 6 Luna Extra High engine plans a drop from an open board', () => {
  const input = demoInput({
    width: 12,
    height: 22,
    filled: [],
    key: '4T',
    row: 1,
    column: 5,
  })

  const log = planWith(chatGpt6LunaExtraHighDemoEngine, input)

  assert.ok(log.length > 0)
  assert.equal(log.includes('H'), true)
  assert.equal(actionAlphabetOnly(log), true)
})

test('a newly registered engine plans from the minimal input', () => {
  const registry = new DemoEngineRegistry()
  const engine = {
    id: 'left-wall',
    name: 'Left wall',
    description: 'Drops every piece in the leftmost column.',
    provider: 'Test provider',
    plan: (board, piece, position) => actionsToward(0, position, 0),
  }
  registry.register(engine)

  const input = demoInput({
    width: 12,
    height: 22,
    key: '1Line',
    row: 1,
    column: 5,
  })

  assert.deepEqual(
    registry.summaries().map((summary) => summary.id),
    ['left-wall'],
  )
  assert.equal(registry.get('left-wall').plan(input.board, input.piece, input.position), 'LLLLLH')
})

test('the engine input is the visible board, the piece cells, and the rotation point', () => {
  const game = createGame(createSelector([0, 1]), 'game-input')
  const session = createSession(game, 'session-input', 'user-input')

  const input = createDemoEngineInput(session)

  assert.equal(input.board.length, session.board.height)
  assert.equal(input.board[0].length, session.board.width)
  assert.equal(input.board.flat().every((value) => value === 0), true)
  // The first catalog piece is the single-cell 1Line.
  assert.deepEqual(input.piece, [[{ row: 0, column: 0 }]])
  assert.deepEqual(input.position, session.activePiece.origin)
})

test('the engine input lists exactly the reachable orientations', () => {
  const inputFor = (pieceId) => {
    const game = createGame([pieceId, pieceId], `game-${pieceId}`)
    return createDemoEngineInput(
      createSession(game, `session-${pieceId}`, 'user-input'),
    )
  }

  assert.equal(inputFor(0).piece.length, 1) // 1Line does not rotate
  assert.equal(inputFor(1).piece.length, 2) // 2Line turns in half turns
  assert.equal(inputFor(6).piece.length, 4) // 4T rotates fully
})

test('the delphi5 engine plans an action log from the minimal input', () => {
  const input = demoInput({
    width: 12,
    height: 22,
    key: '1Line',
    row: 1,
    column: 5,
  })

  const log = withFixedRandom(0, () => planWith(delphi5DemoEngine, input))

  assert.equal(actionAlphabetOnly(log), true)
  assert.equal(log.includes('T'), false)
  assert.ok(log.endsWith('H'))
})

test('the delphi5 engine plans nothing when no placement exists', () => {
  const filled = [0, 1, 2].flatMap((row) =>
    [0, 1, 2].map((column) => [row, column]),
  )
  const input = demoInput({
    width: 3,
    height: 3,
    filled,
    key: '1Line',
    row: 0,
    column: 1,
  })

  assert.equal(planWith(delphi5DemoEngine, input), '')
})

test('the random engine picks among reachable destinations', () => {
  // Column 1 is sealed from the top, so only columns 0 and 2 are reachable.
  const input = demoInput({
    width: 3,
    height: 4,
    filled: [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
    key: '1Line',
    row: 0,
    column: 1,
  })

  const first = withFixedRandom(0, () => planWith(randomDemoEngine, input))
  const last = withFixedRandom(0.999, () => planWith(randomDemoEngine, input))

  assert.equal(first, 'LH')
  assert.equal(last, 'RH')
  assert.equal(actionAlphabetOnly(first), true)
  assert.equal(actionAlphabetOnly(last), true)
})

test('the random engine plans nothing when every column is sealed', () => {
  const filled = [0, 1, 2].flatMap((row) =>
    [0, 1, 2].map((column) => [row, column]),
  )
  const input = demoInput({
    width: 3,
    height: 3,
    filled,
    key: '1Line',
    row: 0,
    column: 1,
  })

  assert.equal(planWith(randomDemoEngine, input), '')
})

/** A board with a single settled cell in the bottom-right corner. */
function boardWithBottomRightMono(width = 12, height = 22) {
  const board = Array.from({ length: height }, () => Array(width).fill(0))
  board[height - 1][width - 1] = 1
  return board
}

/** A real session for `pieceId` whose board is `boardRows`, plus its game. */
function sessionWithBoard(pieceId, boardRows) {
  const game = createGame(() => pieceId, `game-board-${pieceId}`)
  const session = createSession(
    game,
    `session-board-${pieceId}`,
    'user-board',
  )

  return {
    game,
    session: {
      ...session,
      board: createBoardSnapshot(boardFixture(boardRows)),
    },
  }
}

// --- Replaying a demo log the way the driver does ---------------------------

/** Applies one demo code to a demo replay state through the shared engine. */
function applyDemoCode(state, code) {
  switch (code) {
    case 'L':
      return {
        game: state.game,
        session: gameSessionEngine.move(state.session, 'left'),
      }
    case 'R':
      return {
        game: state.game,
        session: gameSessionEngine.move(state.session, 'right'),
      }
    case 'C':
      return {
        game: state.game,
        session: gameSessionEngine.rotate(state.session, 'clockwise'),
      }
    case 'A':
      return {
        game: state.game,
        session: gameSessionEngine.rotate(state.session, 'counterclockwise'),
      }
    case 'H':
      return gameSessionEngine.drop(state.session, state.game)
    default:
      assert.fail(`unexpected demo action: ${code}`)
  }
}

/**
 * Replays a demo action log with the driver's rule: one action, then the log's
 * last-tick move when that action is a hard drop that left the same piece
 * falling, then exactly one gravity tick.
 */
function replayDemoLog(current, log) {
  let state = { game: current.game, session: current.session }

  for (let index = 0; index < log.length; index += 1) {
    const code = log[index]
    const pieceIndex = state.session.nextPieceIndex
    let next = applyDemoCode(state, code)

    if (code === 'H') {
      const lastTickMove = log[index + 1]
      if (
        next.session.status === 'active' &&
        next.session.nextPieceIndex === pieceIndex &&
        (lastTickMove === 'L' || lastTickMove === 'R')
      ) {
        index += 1
        next = applyDemoCode(next, lastTickMove)
      }
    }

    state = gameSessionEngine.tick(next.session, next.game)
  }

  return state
}

/** Applies ticks until the replay's piece locks. */
function settleDemoPiece(current, limit = 40) {
  let state = current
  for (let ticks = 0; ticks < limit; ticks += 1) {
    if (
      state.session.status !== 'active' ||
      state.session.statistics.blocks > 0
    ) {
      break
    }
    state = gameSessionEngine.tick(state.session, state.game)
  }
  return state
}

/** The column the log's lateral moves reach before its hard drop. */
function dropColumnOf(position, log) {
  let column = position.column
  for (const code of log.slice(0, log.indexOf('H'))) {
    if (code === 'L') {
      column -= 1
    } else if (code === 'R') {
      column += 1
    }
  }
  return column
}

/** The board cells a destination settles, following its post-drop side-step. */
function settledCellsOf(board, cells, destination) {
  const landing = demoLandingRow(board, cells, destination.column)
  if (landing === null) {
    return null
  }

  let row = landing
  let column = destination.column
  if (destination.lastTickMove !== null) {
    const shifted =
      destination.lastTickMove === 'L' ? column - 1 : column + 1
    if (demoCanPlaceAt(board, cells, row, shifted)) {
      column = shifted
      while (demoCanPlaceAt(board, cells, row + 1, column)) {
        row += 1
      }
    }
  }

  return demoPieceCells(cells, { row, column })
    .map((cell) => `${cell.row},${cell.column}`)
    .sort()
}

test('the delphi5 engine rotates 4T and 4S as planned next to a corner mono', () => {
  const sortCells = (cells) =>
    [...cells]
      .map((cell) => `${cell.row},${cell.column}`)
      .sort()
      .join(';')

  const cornerMono = boardWithBottomRightMono()
  const cornerWall = boardWithBottomRightMono()
  cornerWall[19][11] = 1

  const boards = [
    { name: 'corner mono', rows: cornerMono },
    { name: 'corner mono with a wall cell above', rows: cornerWall },
  ]

  for (const [pieceId, key] of [
    [6, '4T'],
    [9, '4S'],
  ]) {
    const piece = PIECES_BY_KEY[key]

    for (const boardCase of boards) {
      const boardRows = boardCase.rows
      const label = `${key} next to a ${boardCase.name}`
      const { game, session } = sessionWithBoard(pieceId, boardRows)
      const input = createDemoEngineInput(session)

      const classic = withFixedRandom(0.5, () => planDemoDestination(session))
      const log = withFixedRandom(0.5, () =>
        delphi5DemoEngine.plan(input.board, input.piece, input.position),
      )

      const rotations = [...log].filter((code) => code === 'C').length
      const dropColumn = dropColumnOf(input.position, log)
      const lastTickMove = log.slice(log.indexOf('H') + 1)

      // The engine must choose the classic planner's orientation and column, and
      // append the side-step the planner reports.
      const classicShape = getOccupiedOffsets(
        piece.offsets,
        classic.angle,
        piece.rotationMode,
      ).map((offset) => ({ row: offset.y, column: offset.x }))
      assert.equal(
        sortCells(input.piece[rotations]),
        sortCells(classicShape),
        `wrong orientation for ${label}`,
      )
      assert.equal(dropColumn, classic.column, `wrong column for ${label}`)
      assert.equal(
        lastTickMove,
        classic.lastTickMove ?? '',
        `wrong last-tick move for ${label}`,
      )

      // ...and replaying the log must settle the same cells the plan describes.
      const settled = settleDemoPiece(
        replayDemoLog({ game, session }, log),
      )

      const plannedCells = settledCellsOf(
        input.board,
        input.piece[rotations],
        classic,
      )
      assert.notEqual(
        plannedCells,
        null,
        `planned placement is unreachable for ${label}`,
      )

      const isFixture = (cell) => boardRows[cell.row][cell.column] === 1
      const actualCells = settled.session.board.rows
        .flat()
        .filter((cell) => cell.isOccupied && !isFixture(cell))
        .map((cell) => `${cell.row},${cell.column}`)
        .sort()

      assert.deepEqual(
        actualCells,
        plannedCells,
        `wrong placement for ${label}`,
      )
    }
  }
})

test('replaying a delphi5 log as Action then Tick lands at the planned column', () => {
  const game = createGame(createSelector([0, 1]), 'game-demo')
  const session = createSession(game, 'session-demo', 'user-demo')
  const input = createDemoEngineInput(session)
  const log = withFixedRandom(0, () =>
    delphi5DemoEngine.plan(input.board, input.piece, input.position),
  )

  const settled = settleDemoPiece(replayDemoLog({ game, session }, log))

  assert.equal(log.includes('T'), false)
  assert.equal(settled.session.statistics.blocks, 1)
  assert.equal(settled.session.activePiece.key, session.nextPieceKey)

  // 1Line is one cell, so the settled cell's column is the drop column plus the
  // log's last-tick move.
  const dropColumn = dropColumnOf(input.position, log)
  const lastTickMove = log.slice(log.indexOf('H') + 1)
  const expectedColumn =
    lastTickMove === 'L'
      ? dropColumn - 1
      : lastTickMove === 'R'
        ? dropColumn + 1
        : dropColumn

  const bottom = settled.session.board.rows[settled.session.board.height - 1]
  const occupied = bottom.filter((cell) => cell.isOccupied)
  assert.equal(occupied.length, 1)
  assert.equal(occupied[0].column, expectedColumn)
})


// --- The last-tick move in the action log -----------------------------------

test('actionsToward appends the last-tick move after the hard drop', () => {
  const position = { row: 1, column: 5 }

  assert.equal(actionsToward(0, position, 5), 'H')
  assert.equal(actionsToward(2, position, 3), 'CCLLH')
  assert.equal(actionsToward(0, position, 5, 'R'), 'HR')
  assert.equal(actionsToward(1, position, 7, 'L'), 'CRRHL')
})

test('the delphi5 engine side-steps under a mino on the row before last', () => {
  const width = 12
  const height = 22
  const minoRow = height - 2

  for (let column = 0; column < width; column += 1) {
    const rows = Array.from({ length: height }, () => Array(width).fill(0))
    rows[minoRow][column] = 1

    const { game, session } = sessionWithBoard(0, rows)
    const input = createDemoEngineInput(session)
    const log = withFixedRandom(0.5, () => planWith(delphi5DemoEngine, input))

    // A straight drop in the mino's column would stop on top of it, so the log
    // steers to a neighbour column and side-steps into the pocket on its last
    // tick.
    const dropColumn = dropColumnOf(input.position, log)
    assert.equal(actionAlphabetOnly(log), true, `alphabet for column ${column}`)
    assert.equal(Math.abs(dropColumn - column), 1, `drop column ${column}`)
    assert.equal(log.at(-2), 'H', `hard drop before the side-step ${column}`)
    assert.equal(
      log.at(-1),
      dropColumn < column ? 'R' : 'L',
      `side-step direction ${column}`,
    )

    const settled = settleDemoPiece(replayDemoLog({ game, session }, log))
    const occupied = settled.session.board.rows
      .flat()
      .filter((cell) => cell.isOccupied)
    const fixture = occupied.filter(
      (cell) => cell.row === minoRow && cell.column === column,
    )
    const locked = occupied.filter(
      (cell) => !(cell.row === minoRow && cell.column === column),
    )

    // The settled mino is still there and the piece stays in the pocket below it.
    assert.equal(fixture.length, 1, `the settled mino stays for ${column}`)
    assert.deepEqual(
      locked.map((cell) => `${cell.row},${cell.column}`),
      [`${minoRow + 1},${column}`],
      `pocket placement for ${column}`,
    )
  }
})

test('the destination planner reports the side-step it plans', () => {
  const board = Array.from({ length: 22 }, () => Array(12).fill(0))
  board[20][7] = 1

  const destination = planDemoDestinationForOrientations(board, [
    [{ row: 0, column: 0 }],
  ])

  assert.notEqual(destination, null)
  assert.equal(Math.abs(destination.column - 7), 1)
  assert.equal(destination.lastTickMove, destination.column < 7 ? 'R' : 'L')
})

test('a straight-drop destination carries no last-tick move', () => {
  const session = demoSession({
    width: 12,
    height: 22,
    key: '1Line',
    row: 1,
    column: 6,
  })

  const destination = planDemoDestination(session)

  assert.notEqual(destination, null)
  assert.equal(destination.lastTickMove, null)
})


// --- Headless demo playback --------------------------------------------------

/** A demo engine whose plan is the given log. */
function demoPlaybackEngine(id, plan) {
  return {
    id,
    name: `Engine ${id}`,
    description: 'stub',
    provider: 'Test provider',
    plan,
  }
}

function demoPlaybackSession(seedColumn = 0) {
  const game = createGame(() => 0 , 'demo-game')
  const session = createDemoSession({
    id: 'demo-session',
    userId: 'demo',
    game,
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn,
  })
  return { game, session }
}

/** A playback with a hand-written cached log, as a demo would hold one. */
function playbackWithLog(game, session, engine, actions) {
  return {
    ...createDemoPlayback({ engine, game, session }),
    actions,
    actionIndex: 0,
    plannedPieceIndex: session.nextPieceIndex,
  }
}

test('a demo session opens seeded at the demo starting level', () => {
  const { session } = demoPlaybackSession(7)
  const occupied = occupiedCells(session.board)

  assert.equal(session.statistics.level, DEFAULT_DEMO_STARTING_LEVEL)
  assert.equal(DEFAULT_DEMO_STARTING_LEVEL, 9)
  assert.equal(occupied.length, 1)
  assert.deepEqual([occupied[0].row, occupied[0].column], [20, 7])
  assert.equal(occupied[0].pieceKey, DEMO_SEED_PIECE_KEY)
  assert.equal(session.statistics.score, 0)
  assert.equal(session.statistics.clearedLines, 0)
  assert.equal(session.statistics.blocks, 0)
})

test('seeding changes only the board', () => {
  const game = createGame(() => 0 , 'demo-game')
  const plain = createSession(game, 'plain', 'demo')
  const seeded = withSeededDemoMino(plain, 3)

  assert.deepEqual(seeded.statistics, plain.statistics)
  assert.equal(seeded.statistics.level, 1)
  assert.equal(
    occupiedCells(seeded.board).length,
    1,
  )
  assert.equal(
    isBoardEmpty(plain.board),
    true,
  )
})

test('a seed column outside the board is rejected', () => {
  const { session } = demoPlaybackSession(0)
  assert.throws(() => withSeededDemoMino(session, 12), /seed column/i)
  assert.throws(() => withSeededDemoMino(session, 1.5), /seed column/i)
})

test('the playback applies the action before the tick', () => {
  const { game, session } = demoPlaybackSession()
  const engine = demoPlaybackEngine('stub', () => 'L')
  let playback = createDemoPlayback({ engine, game, session })

  playback = advanceDemoPlayback(playback)
  assert.equal(playback.plans, 1)
  assert.deepEqual(playback.session.activePiece.origin, { row: 1, column: 5 })
  assert.equal(playback.slot, 'tick')

  playback = advanceDemoPlayback(playback)
  assert.deepEqual(playback.session.activePiece.origin, { row: 2, column: 5 })
  assert.equal(playback.slot, 'action')
})


test('a hard drop is followed by the side-step and then the locking tick', () => {
  const { game, session } = demoPlaybackSession()
  const engine = demoPlaybackEngine('stub', () => 'HL')
  let playback = createDemoPlayback({ engine, game, session })

  playback = advanceDemoPlayback(playback)
  assert.deepEqual(playback.session.activePiece.origin, { row: 21, column: 6 })
  assert.equal(playback.session.statistics.blocks, 0)
  assert.equal(playback.slot, 'action')

  playback = advanceDemoPlayback(playback)
  assert.deepEqual(playback.session.activePiece.origin, { row: 21, column: 5 })
  assert.equal(playback.slot, 'tick')

  playback = advanceDemoPlayback(playback)
  assert.equal(playback.session.statistics.blocks, 1)
  assert.equal(playback.session.activePiece.origin.row, 1)
})

test('a settling drop leaves the spawned piece unsteered', () => {
  const { game, session } = demoPlaybackSession()
  const engine = demoPlaybackEngine('stub', () => 'HR')

  const resting = restingSession(game, session)

  const playback = playbackWithLog(resting.game, resting.session, engine, 'HR')
  const dropped = advanceDemoPlayback(playback)
  assert.equal(dropped.session.statistics.blocks, 1)

  const next = advanceDemoPlayback(dropped)
  assert.equal(next.session.activePiece.origin.column, 6)
  assert.equal(next.session.statistics.blocks, 1)
})

test('an exhausted log keeps ticking until the piece locks', () => {
  const { game, session } = demoPlaybackSession()
  const engine = demoPlaybackEngine('stub', () => '')
  let playback = createDemoPlayback({ engine, game, session })

  let steps = 0
  while (playback.session.statistics.blocks === 0 && steps < 200) {
    playback = advanceDemoPlayback(playback)
    steps += 1
  }

  assert.equal(playback.session.statistics.blocks, 1)
  assert.equal(playback.plans, 1)
  assert.equal(playback.actions, '')
})

test('a blocked action leaves the placement and the tick still applies', () => {
  const { game, session } = demoPlaybackSession()
  const engine = demoPlaybackEngine('stub', () => 'L')

  let atWall = session
  for (let moves = 0; moves < 6; moves += 1) {
    atWall = gameSessionEngine.move(atWall, 'left')
  }
  assert.equal(atWall.activePiece.origin.column, 0)

  const playback = playbackWithLog(game, atWall, engine, 'L')
  const blocked = advanceDemoPlayback(playback)
  assert.deepEqual(blocked.session.activePiece.origin, { row: 1, column: 0 })
  assert.equal(blocked.actionIndex, 1)
  assert.equal(blocked.slot, 'tick')
  assert.equal(blocked.log.pieces.at(-1).actions, 'L')

  const ticked = advanceDemoPlayback(blocked)
  assert.deepEqual(ticked.session.activePiece.origin, { row: 2, column: 0 })
})

test('only plan calls are timed', () => {
  const { game, session } = demoPlaybackSession()
  const engine = demoPlaybackEngine('stub', () => '')
  const readings = [0, 0.5, 1, 1.5]
  let read = 0
  const clock = () => readings[read++]

  let playback = createDemoPlayback({ engine, game, session, clock })
  while (playback.plans < 2) {
    playback = advanceDemoPlayback(playback)
  }

  assert.equal(playback.plans, 2)
  assert.equal(playback.planTimeMs, 1)
})

test('an empty log is still a measured plan', () => {
  const { game, session } = demoPlaybackSession()
  const engine = demoPlaybackEngine('stub', () => '')
  const readings = [0, 0.25]
  let read = 0
  const clock = () => readings[read++]

  const playback = advanceDemoPlayback(
    createDemoPlayback({ engine, game, session, clock }),
  )

  assert.equal(playback.plans, 1)
  assert.equal(playback.planTimeMs, 0.25)
  assert.equal(playback.slot, 'tick')
})

test('a full playback ends the session without touching its inputs', () => {
  const { game, session } = demoPlaybackSession()
  const engine = demoPlaybackEngine('stub', () => 'H')
  const sessionBefore = JSON.stringify(session)
  const gameBefore = JSON.stringify(game)
  const pieceIdsBefore = game.pieceIds.length

  const result = playDemoSession({ engine, game, session })

  assert.equal(JSON.stringify(session), sessionBefore)
  assert.equal(JSON.stringify(game), gameBefore)
  assert.equal(result.session.status, 'game-over')
  assert.equal(result.session.gameId, game.id)
  assert.equal(result.plans > 0, true)
  assert.equal(result.game.pieceIds.length > pieceIdsBefore, true)
  assert.equal(
    result.game.pieceIds.length >= result.session.nextPieceIndex,
    true,
  )
})

test('a playback records every applied code and its opening state', () => {
  const { game, session } = demoPlaybackSession(7)
  const engine = demoPlaybackEngine('stub', () => 'HL')
  const result = playDemoSession({ engine, game, session })

  assert.equal(result.log.sessionId, session.id)
  assert.equal(result.log.userId, session.userId)
  assert.equal(result.log.gameId, game.id)
  assert.equal(result.log.level, DEFAULT_DEMO_STARTING_LEVEL)
  assert.equal(result.log.seedColumn, 7)

  const actions = result.log.pieces.map((piece) => piece.actions).join('')
  assert.match(actions, /H/)
  assert.match(actions, /T/)
  assert.equal([...actions].every((action) => 'TLRCAH'.includes(action)), true)
  assert.deepEqual(replayPentixGameSession(result.log, result.game), result.session)
})

test('a discarded settling code is not recorded', () => {
  const { game, session } = demoPlaybackSession()
  const engine = demoPlaybackEngine('stub', () => 'HR')

  const resting = restingSession(game, session)

  const playback = playbackWithLog(resting.game, resting.session, engine, 'HR')
  const dropped = advanceDemoPlayback(playback)

  assert.equal(dropped.log.pieces.length, 1)
  assert.equal(dropped.log.pieces[0].actions, 'H')
  assert.equal(dropped.log.seedColumn, 0)
  assert.equal(dropped.log.level, resting.session.statistics.level)
})

// --- Compact demo log expansion ---------------------------------------------

/** Plays one seeded demo game with a stub engine and the given plan. */
function playedDemo(plan, seedColumn = 0) {
  const game = createGame(() => 3 , 'compact-game')
  const session = createDemoSession({
    id: 'compact-session',
    userId: 'demo',
    game,
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn,
  })

  return playDemoSession({
    engine: demoPlaybackEngine('stub', plan),
    game,
    session,
  })
}

/** The compact form of a played log: one string per piece, no ticks. */
function compactOf(played) {
  return {
    sessionId: played.log.sessionId,
    userId: played.log.userId,
    gameId: played.log.gameId,
    level: played.log.level,
    seedColumn: played.log.seedColumn,
    pieces: played.log.pieces.map((piece) =>
      piece.actions.replaceAll('T', ''),
    ),
  }
}

/** A compact log with the given action strings on a fresh game. */
function expandCodes(pieces, seedColumn = 0) {
  const game = createGame(() => 3 , 'compact-game')

  return expandCompactDemoSessionLog(
    {
      sessionId: 'compact-session',
      userId: 'demo',
      gameId: game.id,
      level: DEFAULT_DEMO_STARTING_LEVEL,
      seedColumn,
      pieces,
    },
    game,
  )
}

test('a compact action string gains one tick after each code', () => {
  const expanded = expandCodes(['LC'])
  const actions = expanded.pieces[0].actions

  assert.equal(expanded.pieces.length, 1)
  assert.equal(expanded.pieces[0].pieceId, 3)
  assert.equal(actions[0], SESSION_ACTIONS.left)
  assert.equal(actions[1], SESSION_ACTIONS.tick)
  assert.equal(
    actions[actions.indexOf(SESSION_ACTIONS.clockwise) + 1],
    SESSION_ACTIONS.tick,
  )
  assert.match(actions, /^LTCTTT+$/)
})

test('a compact log keeps its opening level and seed column', () => {
  const expanded = expandCodes([], 5)
  const game = createGame(() => 3 , 'compact-game')
  const session = replayPentixGameSession(expanded, game)
  const occupied = occupiedCells(session.board)

  assert.equal(expanded.level, DEFAULT_DEMO_STARTING_LEVEL)
  assert.equal(expanded.seedColumn, 5)
  assert.equal(expanded.sessionId, 'compact-session')
  assert.equal(expanded.pieces.length, 0)
  assert.equal(session.statistics.level, DEFAULT_DEMO_STARTING_LEVEL)
  assert.equal(occupied.length, 1)
  assert.deepEqual([occupied[0].row, occupied[0].column], [20, 5])
})

test('a hard drop keeps its side-step before the locking tick', () => {
  const expanded = expandCodes(['HL'])

  assert.equal(expanded.pieces.length, 1)
  assert.equal(expanded.pieces[0].actions, 'HLT')
})

test('a piece that ticks alone gains a trailing tick run', () => {
  const expanded = expandCodes(['L'])

  assert.equal(expanded.pieces.length, 1)
  assert.match(expanded.pieces[0].actions, /^LTT+$/)
})

test('an empty action string ticks until the piece settles', () => {
  const expanded = expandCodes([''])

  assert.equal(expanded.pieces.length, 1)
  assert.match(expanded.pieces[0].actions, /^TT+$/)
  assert.equal(
    [...expanded.pieces[0].actions].every(
      (code) => code === SESSION_ACTIONS.tick,
    ),
    true,
  )
})

test('an unknown compact code is rejected', () => {
  assert.throws(() => expandCodes(['HX']), /unknown compact demo action/)
  assert.throws(() => expandCodes(['T']), /unknown compact demo action/)
})

test('the expanded compact log matches live playback', () => {
  for (const plan of ['H', 'HL', 'LC', 'RRRRR', '']) {
    const played = playedDemo(() => plan)
    const expanded = expandCompactDemoSessionLog(compactOf(played), played.game)

    assert.deepEqual(expanded.pieces, played.log.pieces)
    assert.deepEqual(
      replayPentixGameSession(expanded, played.game),
      played.session,
    )
    assert.equal(expanded.level, DEFAULT_DEMO_STARTING_LEVEL)
    assert.equal(expanded.seedColumn, 0)
  }
})

test('a full delphi5 game expands to its own live log', () => {
  const played = playedDemo((board, piece, position) =>
    delphi5DemoEngine.plan(board, piece, position),
  )
  const expanded = expandCompactDemoSessionLog(compactOf(played), played.game)

  assert.equal(played.session.status, 'game-over')
  assert.equal(expanded.pieces.length, played.log.pieces.length)
  assert.deepEqual(expanded.pieces, played.log.pieces)
  assert.deepEqual(
    replayPentixGameSession(expanded, played.game),
    played.session,
  )
})


// --- Compact codecs ----------------------------------------------------------

/** A `12 ? 22` board with the given settled cells, each with a piece key. */
function settledBoard(cells) {
  const board = boardFixture()
  for (const [row, column, pieceKey] of cells) {
    board.setCell(row, column, pieceKey)
  }

  return createBoardSnapshot(board)
}

test('a board line round-trips occupancy', () => {
  const board = settledBoard([
    [0, 0, '4T'],
    [21, 11, '5Cross'],
  ])
  const line = encodeBoardLine(board)

  assert.equal(line.length, 264)
  assert.equal(line[0], '1')
  assert.equal(line[263], '1')

  const decoded = decodeBoardLine(12, 22, line)
  assert.equal(decoded.width, 12)
  assert.equal(decoded.height, 22)
  assert.equal(occupiedCells(decoded).length, 2)
  assert.equal(decoded.rows[0][0].isOccupied, true)
  assert.equal(decoded.rows[21][11].isOccupied, true)
  assert.equal(decoded.rows[0][0].pieceKey, undefined)
})

test('a cell value round-trips a piece colour', () => {
  const board = settledBoard([[0, 0, '4T']])
  const cells = encodeBoardCells(board)
  const bytes = [...Buffer.from(cells, 'base64')]

  assert.equal(bytes.length, 264)
  assert.equal(bytes[0], 7)
  assert.equal(bytes[1], 0)

  const decoded = decodeBoardCells(12, 22, cells)
  const settled = decoded.rows[0][0]
  assert.equal(settled.isOccupied, true)
  assert.equal(settled.pieceKey, '4T')
  assert.equal(occupiedCells(decoded).length, 1)
  assert.equal(decoded.rows[1][0].isOccupied, false)
  assert.equal(decoded.rows[1][0].pieceKey, undefined)
})

test('a piece sequence round-trips its ids', () => {
  const pieceIds = [0, 3, 28]

  assert.equal(encodePieceIds(pieceIds), 'AAMc')
  assert.equal(encodePieceIds(pieceIds), Buffer.from(pieceIds).toString('base64'))
  assert.deepEqual(decodePieceIds('AAMc'), pieceIds)
})

test('the base64 forms match the value an earlier build wrote', () => {
  assert.equal(
    encodeBoardCells(settledBoard([])),
    Buffer.from(new Array(264).fill(0)).toString('base64'),
  )
  assert.equal(
    encodePieceIds([3, 3, 0, 28]),
    Buffer.from([3, 3, 0, 28]).toString('base64'),
  )
})

test('a short board line is rejected', () => {
  assert.throws(
    () => decodeBoardLine(12, 22, '0'.repeat(100)),
    /Board line holds 100 characters instead of 264/,
  )
})

test('a character outside the line alphabet is rejected', () => {
  assert.throws(
    () => decodeBoardLine(12, 22, `2${'0'.repeat(263)}`),
    /Board line holds the character "2"/,
  )
})

test('a board size that is not positive is rejected', () => {
  assert.throws(() => decodeBoardLine(0, 22, ''), /not a pair of positive integers/)
  assert.throws(
    () => decodeBoardCells(12, -1, ''),
    /not a pair of positive integers/,
  )
})

test('a cell value of the wrong length is rejected', () => {
  assert.throws(
    () => decodeBoardCells(12, 22, Buffer.from([1, 1, 1]).toString('base64')),
    /Board cell value holds 3 bytes instead of 264/,
  )
})

test('an unknown cell byte is rejected', () => {
  const bytes = new Array(264).fill(0)
  bytes[0] = 200

  assert.throws(
    () => decodeBoardCells(12, 22, Buffer.from(bytes).toString('base64')),
    /Piece id 199 in the board cell value is not in the piece catalog/,
  )
})

test('an empty id value is rejected', () => {
  assert.throws(() => decodePieceIds(''), /Piece id value "" holds no piece id/)
})

test('an id outside the catalog is rejected', () => {
  assert.throws(
    () => decodePieceIds(Buffer.from([0, 200]).toString('base64')),
    /Piece id 200 is not in the piece catalog/,
  )
})

test('a value outside the base64 alphabet is rejected', () => {
  assert.throws(() => decodePieceIds('AA$c'), /holds the character "\$"/)
  assert.throws(
    () => decodeBoardCells(12, 22, 'A'.repeat(351)),
    /is not a padded base64 value/,
  )
})

test('a timestamp round-trips its milliseconds', () => {
  const milliseconds = 1795946400000
  const value = encodeTimestamp(milliseconds)
  const buffer = Buffer.alloc(6)
  buffer.writeUIntBE(milliseconds, 0, 6)

  assert.equal(value, 'AaImv0kA')
  assert.equal(value.length, 8)
  assert.equal(value, buffer.toString('base64'))
  assert.equal(decodeTimestamp(value), milliseconds)

  assert.equal(encodeTimestamp(0), 'AAAAAAAA')
  assert.equal(decodeTimestamp(encodeTimestamp(0)), 0)
  assert.equal(
    decodeTimestamp(encodeTimestamp(MAX_TIMESTAMP_MILLISECONDS)),
    MAX_TIMESTAMP_MILLISECONDS,
  )
})

test('a timestamp outside the range is rejected', () => {
  assert.throws(
    () => encodeTimestamp(-1),
    /Timestamp -1 is not an integer from 0 to 281474976710655/,
  )
  assert.throws(
    () => encodeTimestamp(281474976710656),
    /Timestamp 281474976710656 is not an integer from 0 to 281474976710655/,
  )
  assert.throws(() => encodeTimestamp(1.5), /Timestamp 1\.5 is not an integer/)
})

test('a timestamp value of the wrong byte count is rejected', () => {
  assert.throws(
    () => decodeTimestamp('AAAA'),
    /Timestamp value "AAAA" holds 3 bytes instead of 6/,
  )
})

test('a timestamp character outside the base64 alphabet is rejected', () => {
  assert.throws(
    () => decodeTimestamp('AA-AAA=='),
    /Timestamp value "AA-AAA==" holds the character "-"/,
  )
})

const UTC_MILLISECONDS = 1795946400000
const UTC_DATE = '2026-11-29T10:00:00.000Z'

test('a millisecond count round-trips its UTC date', () => {
  const value = utcDateFromMillis(UTC_MILLISECONDS)

  assert.equal(value, UTC_DATE)
  assert.equal(value.length, 24)
  assert.match(value, UTC_DATE_PATTERN)
  assert.equal(isUtcDate(value), true)
  assert.equal(millisFromUtcDate(value), UTC_MILLISECONDS)
})

test('a Date value becomes its UTC date string', () => {
  assert.equal(utcDateFromInstant(new Date(UTC_MILLISECONDS)), UTC_DATE)
  assert.equal(utcDateFromInstant(new Date(0)), '1970-01-01T00:00:00.000Z')
})

test('a value in another date form is rejected', () => {
  const rejected = [
    '2026-11-29T10:00:00',
    '2026-11-29T10:00:00Z',
    '2026-11-29T14:00:00.000+04:00',
    '2026-11-29 10:00:00.000Z',
    '2026-11-29T10:00:00.000',
  ]

  for (const value of rejected) {
    assert.equal(isUtcDate(value), false, value)
    assert.equal(millisFromUtcDate(value), undefined, value)
  }

  assert.equal(isUtcDate('2026-13-45T10:00:00.000Z'), true)
  assert.equal(millisFromUtcDate('2026-13-45T10:00:00.000Z'), undefined)
})

test('two UTC dates compare as instants', () => {
  const earlier = '2026-11-29T23:30:00.000Z'
  const later = '2026-11-30T00:30:00.000Z'

  assert.equal(compareUtcDates(earlier, later), -1)
  assert.equal(compareUtcDates(later, earlier), 1)
  assert.equal(compareUtcDates(earlier, earlier), 0)
})

test('one UTC date formats in a named zone', () => {
  const options = { format: 'yyyy-LL-dd HH:mm', locale: 'en-GB' }

  assert.equal(
    formatUtcDateInZone(UTC_DATE, { ...options, timeZone: 'Europe/Saratov' }),
    '2026-11-29 14:00',
  )
  assert.equal(
    formatUtcDateInZone(UTC_DATE, { ...options, timeZone: 'America/New_York' }),
    '2026-11-29 05:00',
  )
  assert.equal(
    formatUtcDateInZone(UTC_DATE, { ...options, timeZone: 'Asia/Tokyo' }),
    '2026-11-29 19:00',
  )
  assert.equal(
    formatUtcDateInZone(UTC_DATE, { timeZone: 'Asia/Tokyo' }),
    '2026-11-29 19:00',
  )
})

test('a value or zone outside the form answers undefined', () => {
  assert.equal(
    formatUtcDateInZone('not-a-date', { timeZone: 'Asia/Tokyo' }),
    undefined,
  )
  assert.equal(
    formatUtcDateInZone(UTC_DATE, { timeZone: 'Nowhere/Unknown' }),
    undefined,
  )
  assert.throws(() => utcDateFromMillis(Number.NaN), RangeError)
})

// --- Logging ---------------------------------------------------------------

test('the noop logger writes nothing', () => {
  const logger = createNoopLogger()

  assert.doesNotThrow(() => {
    logger.debug('debug line')
    logger.info('info line', { userId: 'u-1' })
    logger.warn('warn line')
    logger.error('error line', new Error('boom'), { sessionId: 's-1' })
  })
})

test('the memory logger keeps the four levels in order', () => {
  const logger = createMemoryLogger({
    clock: () => new Date('2026-11-30T10:00:00.000Z'),
  })

  logger.debug('debug line')
  logger.info('info line', { userId: 'u-1' })
  logger.warn('warn line')
  logger.error('error line', new Error('boom'), { sessionId: 's-1' })

  const records = logger.records
  assert.deepEqual(
    records.map((record) => record.level),
    ['debug', 'info', 'warn', 'error'],
  )
  assert.equal(records[0].time, '2026-11-30T10:00:00.000Z')
  assert.equal(records[1].context.userId, 'u-1')
  assert.equal(records[3].error.name, 'Error')
  assert.equal(records[3].error.message, 'boom')
  assert.equal(records[3].context.sessionId, 's-1')
})

test('a caught unknown value passes to error without a cast', () => {
  const logger = createMemoryLogger()

  try {
    throw 'plain failure'
  } catch (error) {
    logger.error('Operation failed', error, { userId: 'u-1' })
  }

  assert.equal(logger.records[0].error.name, 'string')
  assert.equal(logger.records[0].error.message, 'plain failure')
  assert.equal(logger.records[0].context.userId, 'u-1')
})


test('a valid correlation id passes the accept rule', () => {
  assert.equal(CORRELATION_ID_HEADER, 'x-correlation-id')
  assert.equal(CORRELATION_ID_MAX_LENGTH, 64)
  assert.equal(
    normalizeCorrelationId('0192f4c1-8f3a-7c2b-9d10-5a6b7c8d9e0f'),
    '0192f4c1-8f3a-7c2b-9d10-5a6b7c8d9e0f',
  )
})

test('a padded correlation id returns the trimmed value', () => {
  assert.equal(normalizeCorrelationId('  abc-123  '), 'abc-123')
})

test('a correlation id with a space or a newline fails the rule', () => {
  assert.equal(normalizeCorrelationId('abc 123'), undefined)
  assert.equal(normalizeCorrelationId('abc\n123'), undefined)
  assert.equal(normalizeCorrelationId('abc:123'), undefined)
})

test('an empty, absent, or over-long correlation id fails the rule', () => {
  assert.equal(normalizeCorrelationId(undefined), undefined)
  assert.equal(normalizeCorrelationId('   '), undefined)
  assert.equal(normalizeCorrelationId('a'.repeat(64)), 'a'.repeat(64))
  assert.equal(normalizeCorrelationId('a'.repeat(65)), undefined)
})



test('the default user settings hold the five player choices', () => {
  assert.deepEqual(DEFAULT_USER_SETTINGS, {
    highScores: { showAi: false },
    game: {
      rotateDirection: 'counterclockwise',
      startingLevel: 9,
      showNextPiece: false,
      demoEngines: defaultDemoEngineIds(),
    },
  })
})

test('the user settings level bounds are the game level bounds', () => {
  assert.equal(MIN_GAME_LEVEL, 0)
  assert.equal(MAX_GAME_LEVEL, 9)
  assert.equal(DEFAULT_USER_SETTINGS.game.startingLevel, MAX_GAME_LEVEL)
})

test('the empty user settings object keeps every default', () => {
  assert.deepEqual(mergeUserSettings({}), DEFAULT_USER_SETTINGS)
})

test('the built package exports the settings snapshot type', () => {
  const declaration = readFileSync(
    new URL('../packages/pentix-core/dist/index.d.ts', import.meta.url),
    'utf8',
  )

  assert.match(declaration, /UserSettingsSnapshot/)
  assert.match(declaration, /DEFAULT_DEMO_ENGINE_COUNT/)
  assert.match(declaration, /defaultDemoEngineIds/)
  assert.match(declaration, /normalizeDemoEngineIds/)

  const engineDeclaration = readFileSync(
    new URL('../packages/pentix-core/dist/demo-engine.d.ts', import.meta.url),
    'utf8',
  )
  assert.match(engineDeclaration, /readonly provider: string/)
})

test('a stored setting overrides one default and keeps the others', () => {
  assert.deepEqual(
    mergeUserSettings({ game: { startingLevel: 3 } }),
    {
      highScores: { showAi: false },
      game: {
        rotateDirection: 'counterclockwise',
        startingLevel: 3,
        showNextPiece: false,
        demoEngines: defaultDemoEngineIds(),
      },
    },
  )
})

// --- Demo benchmark ---------------------------------------------------------

const BENCHMARK_SUITE_URL = new URL(
  '../benchmarks/demo-engine/suite.json',
  import.meta.url,
)

/** One valid case of `100` single-mino pieces. */
function benchmarkOneLineCase(index, seedColumn = index % 10) {
  return {
    id: `case-${String(index + 1).padStart(2, '0')}`,
    seedColumn,
    pieceIds: Array.from({ length: DEMO_BENCHMARK_PIECE_COUNT }, () => 0),
  }
}

/** One valid suite value of `20` cases. */
function benchmarkSuiteValue() {
  return {
    version: DEMO_BENCHMARK_SUITE_VERSION,
    cases: Array.from({ length: DEMO_BENCHMARK_CASE_COUNT }, (_, index) =>
      benchmarkOneLineCase(index),
    ),
  }
}

/** An engine that drops each piece into the next column of a ten-column cycle. */
function benchmarkSpreadEngine() {
  let callCount = 0
  return demoPlaybackEngine('spread', (board, piece, position) => {
    const targetColumn = callCount % 10
    callCount += 1
    const delta = targetColumn - position.column
    const moves = delta > 0 ? 'R'.repeat(delta) : 'L'.repeat(-delta)
    return `${moves}H`
  })
}

test('the committed benchmark suite holds thirty-two cases of one hundred pieces', () => {
  const suite = validateDemoBenchmarkSuite(
    JSON.parse(readFileSync(BENCHMARK_SUITE_URL, 'utf8')),
  )
  const catalogPieceIds = new Set(PIECE_CATALOG.map((piece) => piece.id))

  assert.equal(suite.version, 1)
  assert.equal(suite.version, DEMO_BENCHMARK_SUITE_VERSION)
  assert.equal(suite.cases.length, 32)
  assert.equal(suite.cases.length, DEMO_BENCHMARK_CASE_COUNT)
  suite.cases.forEach((benchmarkCase, index) => {
    assert.equal(benchmarkCase.id, `case-${String(index + 1).padStart(2, '0')}`)
    assert.equal(benchmarkCase.pieceIds.length, 100)
    assert.equal(benchmarkCase.pieceIds.length, DEMO_BENCHMARK_PIECE_COUNT)
    assert.equal(Number.isInteger(benchmarkCase.seedColumn), true)
    assert.equal(
      benchmarkCase.seedColumn >= 0 && benchmarkCase.seedColumn <= 9,
      true,
    )
    assert.equal(
      benchmarkCase.pieceIds.every((pieceId) => catalogPieceIds.has(pieceId)),
      true,
    )
  })
})

test('the suite validator rejects a wrong version', () => {
  const suite = { ...benchmarkSuiteValue(), version: 2 }
  assert.throws(() => validateDemoBenchmarkSuite(suite), /version must be 1/)
})

test('the suite validator rejects a wrong case count', () => {
  const suite = benchmarkSuiteValue()
  suite.cases.pop()
  assert.throws(
    () => validateDemoBenchmarkSuite(suite),
    /must hold 32 cases/,
  )
})

test('the suite validator rejects a repeated case id', () => {
  const suite = benchmarkSuiteValue()
  suite.cases[1] = { ...suite.cases[1], id: 'case-01' }
  assert.throws(() => validateDemoBenchmarkSuite(suite), /is repeated/)
})

test('the suite validator rejects a short piece list', () => {
  const suite = benchmarkSuiteValue()
  suite.cases[0].pieceIds = suite.cases[0].pieceIds.slice(0, 99)
  assert.throws(
    () => validateDemoBenchmarkSuite(suite),
    /must hold 100 piece ids/,
  )
})

test('the suite validator rejects an unknown piece id', () => {
  const suite = benchmarkSuiteValue()
  suite.cases[0].pieceIds = suite.cases[0].pieceIds.map((pieceId, index) =>
    index === 0 ? 99 : pieceId,
  )
  assert.throws(
    () => validateDemoBenchmarkSuite(suite),
    /unknown piece id: 99/,
  )
})

test('the suite validator rejects a non-integer piece id', () => {
  const suite = benchmarkSuiteValue()
  suite.cases[0].pieceIds = suite.cases[0].pieceIds.map((pieceId, index) =>
    index === 0 ? 1.5 : pieceId,
  )
  assert.throws(
    () => validateDemoBenchmarkSuite(suite),
    /unknown piece id: 1\.5/,
  )
})

test('the suite validator rejects a seed column outside the range', () => {
  const suite = benchmarkSuiteValue()
  suite.cases[0].seedColumn = 10
  assert.throws(
    () => validateDemoBenchmarkSuite(suite),
    /seedColumn must be an integer from 0 to 9/,
  )
})


test('a benchmark case places all one hundred pieces', () => {
  const engine = benchmarkSpreadEngine()
  const row = runDemoBenchmarkCase(engine, benchmarkOneLineCase(0, 3))

  assert.equal(row.caseId, 'case-01')
  assert.equal(row.placedPieceCount, DEMO_BENCHMARK_PIECE_COUNT)
  assert.equal(row.score > 0, true)
  assert.equal(typeof row.planTimeMs, 'number')
})

test('a benchmark case stops at game over before the last piece', () => {
  const engine = demoPlaybackEngine('drop', () => 'H')
  const row = runDemoBenchmarkCase(engine, benchmarkOneLineCase(0, 0))

  assert.equal(row.caseId, 'case-01')
  assert.equal(row.placedPieceCount > 0, true)
  assert.equal(row.placedPieceCount < DEMO_BENCHMARK_PIECE_COUNT, true)
})

test('a benchmark run leaves the engine input and the case list unchanged', () => {
  const benchmarkCase = benchmarkOneLineCase(0, 2)
  const originalPieceIds = [...benchmarkCase.pieceIds]
  let firstBoard
  let boardCopy
  const engine = demoPlaybackEngine('probe', (board) => {
    if (firstBoard === undefined) {
      firstBoard = board
      boardCopy = board.map((row) => [...row])
    }
    return 'H'
  })

  runDemoBenchmarkCase(engine, benchmarkCase)

  assert.deepEqual(firstBoard, boardCopy)
  assert.deepEqual(benchmarkCase.pieceIds, originalPieceIds)
})

test('two benchmark runs of one case match for a deterministic engine', () => {
  const first = runDemoBenchmarkCase(
    benchmarkSpreadEngine(),
    benchmarkOneLineCase(0, 3),
  )
  const second = runDemoBenchmarkCase(
    benchmarkSpreadEngine(),
    benchmarkOneLineCase(0, 3),
  )

  assert.deepEqual(
    [first.score, first.clearedLineCount, first.placedPieceCount],
    [second.score, second.clearedLineCount, second.placedPieceCount],
  )
})

test('benchmark totals sum every case row', () => {
  const suite = {
    version: DEMO_BENCHMARK_SUITE_VERSION,
    cases: [benchmarkOneLineCase(0, 0), benchmarkOneLineCase(1, 4)],
  }
  const result = runDemoBenchmarkSuite(benchmarkSpreadEngine(), suite)

  assert.equal(result.rows.length, 2)
  assert.equal(
    result.totals.totalScore,
    result.rows[0].score + result.rows[1].score,
  )
  assert.equal(
    result.totals.totalClearedLineCount,
    result.rows[0].clearedLineCount + result.rows[1].clearedLineCount,
  )
  assert.equal(
    result.totals.totalPlacedPieceCount,
    result.rows[0].placedPieceCount + result.rows[1].placedPieceCount,
  )
  assert.equal(
    result.totals.totalPlanTimeMs,
    Math.round(
      (result.rows[0].planTimeMs + result.rows[1].planTimeMs) * 1000,
    ) / 1000,
  )
})

test('a benchmark entry holds the heading, the table, and the total row', () => {
  const result = {
    rows: [
      {
        caseId: 'case-01',
        score: 120,
        clearedLineCount: 1,
        placedPieceCount: 100,
        planTimeMs: 12.3456,
      },
      {
        caseId: 'case-02',
        score: 80,
        clearedLineCount: 0,
        placedPieceCount: 40,
        planTimeMs: 0.5,
      },
    ],
    totals: {
      totalScore: 200,
      totalClearedLineCount: 1,
      totalPlacedPieceCount: 140,
      totalPlanTimeMs: 12.8456,
    },
  }

  const entry = formatDemoBenchmarkEntry(
    '2026-12-20 - PEN-70. refactor-pentix-branch-rules',
    result,
  )

  assert.equal(
    entry,
    [
      '## 2026-12-20 - PEN-70. refactor-pentix-branch-rules',
      '',
      '| Case | Score | Lines | Pieces | Plan time ms |',
      '| --- | --- | --- | --- | --- |',
      '| case-01 | 120 | 1 | 100 | 12.346 |',
      '| case-02 | 80 | 0 | 40 | 0.5 |',
      '| Total | 200 | 1 | 140 | 12.846 |',
      '',
    ].join('\n'),
  )
})

test('a benchmark result header names the engine', () => {
  const header = formatDemoBenchmarkHeader(
    demoPlaybackEngine('stub', () => ''),
  )

  assert.equal(header, '# Demo engine: Engine stub (stub)')
})


test('the benchmark title joins the date, the branch, and the comment', () => {
  const title = formatDemoBenchmarkTitle({
    date: '2026-12-20',
    branch: 'PEN-70',
    comment: 'refactor-pentix-branch-rules',
  })

  assert.equal(title, '2026-12-20 - PEN-70. refactor-pentix-branch-rules')
  assert.throws(
    () =>
      formatDemoBenchmarkTitle({
        date: '20-12-2026',
        branch: 'PEN-70',
        comment: 'work',
      }),
    /YYYY-MM-DD/,
  )
  assert.throws(
    () =>
      formatDemoBenchmarkTitle({
        date: '2026-12-20',
        branch: 'PEN-70',
        comment: ' ',
      }),
    /must not be empty/,
  )
})

test('the benchmark comment comes from the tip commit subject', () => {
  assert.equal(
    commentFromSubject('PEN-70. refactor-pentix-branch-rules', 'PEN-70'),
    'refactor-pentix-branch-rules',
  )
  assert.equal(
    commentFromSubject('PEN-70. refactor-pentix-branch-rules', 'PEN-71'),
    'PEN-70. refactor-pentix-branch-rules',
  )
  assert.equal(
    commentFromSubject('refactor-pentix-branch-rules', 'PEN-70'),
    'refactor-pentix-branch-rules',
  )
})

test('the benchmark title facts take options over git values', () => {
  const millis = millisFromUtcDate('2026-12-20T10:00:00.000Z')

  const optionFacts = resolveTitleFacts({
    branchOption: 'PEN-69',
    commentOption: 'add-demo-analysis-copy',
    dateOption: undefined,
    gitBranch: 'PEN-71',
    gitSubject: 'PEN-71. work',
    millis,
  })
  assert.deepEqual(optionFacts, {
    date: '2026-12-20',
    branch: 'PEN-69',
    comment: 'add-demo-analysis-copy',
  })

  const gitFacts = resolveTitleFacts({
    gitBranch: 'PEN-70',
    gitSubject: 'PEN-70. refactor-pentix-branch-rules',
    millis,
  })
  assert.deepEqual(gitFacts, {
    date: '2026-12-20',
    branch: 'PEN-70',
    comment: 'refactor-pentix-branch-rules',
  })

  assert.throws(
    () => resolveTitleFacts({ gitBranch: '', gitSubject: 'work', millis }),
    /branch is unknown/,
  )
})

test('the benchmark argument parser reads every option', () => {
  const options = parseArguments([
    '--engine-dir',
    'out',
    '--branch',
    'PEN-69',
    '--comment',
    'demo',
    '--date',
    '2026-12-20',
  ])

  assert.deepEqual(options, {
    engineDir: 'out',
    branch: 'PEN-69',
    comment: 'demo',
    date: '2026-12-20',
    help: false,
  })
  assert.equal(parseArguments(['--help']).help, true)
  assert.throws(() => parseArguments(['--bogus']), /Unknown option/)
  assert.throws(() => parseArguments(['--branch']), /needs a value/)
})

