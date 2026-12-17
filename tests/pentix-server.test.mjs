import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { promisify } from 'node:util'
import { v7 as uuidv7 } from 'uuid'

import { PentixGameLifecycle, startPentixServer } from '../apps/pentix-server/dist/server.js'
import { DemoRunService, playingTimePer1000PiecesMs } from '../apps/pentix-server/dist/demo-runs.js'
import {
  DemoRunGameStandingSchema,
  DemoRunSnapshotSchema,
  ErrorResponseSchema,
  GameHighScoreListSchema,
  GameReplaySchema,
  HighScoreDetailSchema,
  HighScoreListSchema,
  HighScoreSessionSummarySchema,
  PentixGameSchema,
  PentixGameSessionSchema,
  ReplayTargetSchema,
  SessionImportSchema,
  UserListSchema,
  UserSchema,
  UserSettingsResponseSchema,
  UserSettingsSchema,
} from '../apps/pentix-server/dist/api/schemas.js'
import {
  buildPentixRoutes,
  listPentixRouteKeys,
} from '../apps/pentix-server/dist/api/routes.js'
import { DEFAULT_BEST_SESSION_COUNT } from '../apps/pentix-server/dist/best-sessions.js'
import { buildGameReplay } from '../apps/pentix-server/dist/game-replays.js'
import { buildHighScoreDetail } from '../apps/pentix-server/dist/high-score-details.js'
import { buildReplayTarget } from '../apps/pentix-server/dist/replay-targets.js'
import {
  bestFinishedSessionOfUser,
  recordReplayedSession,
} from '../apps/pentix-server/dist/replayed-sessions.js'
import { buildGameHighScores } from '../apps/pentix-server/dist/game-high-scores.js'
import { createInMemoryStorage } from '../apps/pentix-server/dist/storage/memory.js'
import { UserSettingsService } from '../apps/pentix-server/dist/user-settings.js'
import {
  compareHighScoreEntries,
  orderHighScoreEntries,
} from '../apps/pentix-server/dist/storage/high-scores.js'
import { toCompactHighScore } from '../apps/pentix-server/dist/api/compact-views.js'
import {
  STORAGE_SCHEMA_VERSION,
  createSqliteStorage,
} from '../apps/pentix-server/dist/storage/sqlite.js'
import {
  HIGH_SCORE_TABLE_SIZE,
  HighScoreService,
  achievedAtFromSessionId,
} from '../apps/pentix-server/dist/high-scores.js'
import {
  createStorageBackup,
  formatBackupStamp,
} from '../apps/pentix-server/dist/storage/backup.js'
import { StorageError } from '../apps/pentix-server/dist/storage/errors.js'
import {
  createPinoLogger,
  logFileStamp,
  readLogLevel,
} from '../apps/pentix-server/dist/logging.js'
import { startupBannerLines } from '../apps/pentix-server/dist/startup-banner.js'
import {
  AUTH_TOKEN_LIFETIME_DAYS,
  createAuthToken,
  hashAuthToken,
} from '../apps/pentix-server/dist/auth.js'
import {
  createPasswordHash,
  verifyPassword,
} from '../apps/pentix-server/dist/credentials.js'
import {
  DEFAULT_SETTINGS_FILE,
  DEFAULT_LOG_DIRECTORY,
  loadPentixServerSettings,
  SettingsError,
} from '../apps/pentix-server/dist/settings.js'
import {
  AUTH_TOKEN_LENGTH,
  createDemoSession,
  toGameSessionResult,
  createMemoryLogger,
  createPentixGame,
  createPentixGameSession,
  createUser,
  isUtcDate,
  decodeBoardCells,
  decodePieceIds,
  decodeTimestamp,
  encodeTimestamp,
  DEFAULT_DEMO_STARTING_LEVEL,
  demoEngineAvailableIds,
  demoEngineRegistry,
  GAME_HIGH_SCORE_ROW_COUNT,
  gameSessionEngine,
  getPieceDefinition,
  PIECE_CATALOG,
  playDemoSession,
  replayPentixGameSession,
} from '#pentix/core'

const UNKNOWN_UUID_V7 = '018cc251-f400-7000-8000-000000000000'

/** The version prefix the tests expect. Kept local so a server change fails. */
const API_BASE_PATH = '/v1'

/** The content type that every JSON answer carries. */
const JSON_CONTENT_TYPE = 'application/json; charset=utf-8'

function apiPath(path) {
  return `${API_BASE_PATH}${path}`
}

function apiUrl(url, path) {
  return `${url}${apiPath(path)}`
}

/**
 * Asserts one UUIDv7 value. The pattern stays local on purpose: it states the
 * form a second time, so a change in the server fails this check.
 */
function assertUuidV7(value) {
  assert.equal(typeof value, 'string')
  assert.match(
    value,
    /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
  )
}

async function startTestServer() {
  return startPentixServer({
    host: '127.0.0.1',
    port: 0,
  })
}

/**
 * Opens one server, runs the callback, and closes the server whatever the
 * callback does, so a test states only its own body.
 */
async function withServerHandle(open, run) {
  const handle = await open()

  try {
    await run(handle)
  } finally {
    await handle.close()
  }
}

/** Opens one test server over a supplied context and closes it after the run. */
async function withServerContext(context, run) {
  return withServerHandle(
    () => startPentixServer({ host: '127.0.0.1', port: 0, context }),
    run,
  )
}

/** Asserts one `{ message }` rejection with its status code and message. */
async function assertRejection(response, statusCode, messagePattern) {
  const payload = await response.json()

  assert.equal(response.status, statusCode, JSON.stringify(payload))
  assert.equal(typeof payload.message, 'string')
  assert.ok(payload.message.length > 0)
  if (messagePattern !== undefined) {
    assert.match(payload.message, messagePattern)
  }

  return payload
}

/**
 * A fake lifecycle over session records and games, for the score builders. It
 * states the stored-session rule a second time, so the builders are checked
 * against an independent implementation.
 */
function fakeLifecycle(records, games) {
  const byId = new Map(records.map((record) => [record.session.id, record]))
  const gameOf = (gameId) => games.find((game) => game.id === gameId)

  return {
    getReplayedSession: (sessionId) => byId.get(sessionId)?.session,
    getSessionLog: (sessionId) => byId.get(sessionId)?.log,
    getGame: gameOf,
    listGameSessions: (gameId) =>
      records
        .filter((record) => record.session.gameId === gameId)
        .map(({ session, log, user }) => ({
          session,
          log,
          ...(user === undefined ? {} : { user }),
        })),
    findStoredSession(sessionId) {
      const record = byId.get(sessionId)
      const game =
        record === undefined ? undefined : gameOf(record.session.gameId)

      return record === undefined || game === undefined
        ? undefined
        : { session: record.session, log: record.log, game }
    },
    findFinishedSession(sessionId) {
      const stored = this.findStoredSession(sessionId)

      return stored === undefined || stored.session.status !== 'game-over'
        ? undefined
        : stored
    },
  }
}

async function post(url, path, body) {
  const options = { method: 'POST' }
  if (body !== undefined) {
    options.headers = { 'content-type': 'application/json' }
    options.body = typeof body === 'string' ? body : JSON.stringify(body)
  }

  return fetch(`${url}${path}`, options)
}

async function createTestUser(handle, name = 'Ada') {
  const response = await post(handle.url, apiPath('/users'), { name })
  assert.equal(response.status, 201)
  return response.json()
}

/** Registers one account and returns its session answer with the token. */
async function registerTestAccount(
  handle,
  name = 'Ada',
  password = 'correct horse',
) {
  const response = await post(handle.url, apiPath('/auth/register'), {
    name,
    password,
  })
  assert.equal(response.status, 201, await response.clone().text())
  return response.json()
}

/** Builds the bearer header of one token. */
function authHeaders(token) {
  return { authorization: `Bearer ${token}` }
}

/** Posts one JSON body with the bearer header of one token. */
async function postAs(url, path, body, token) {
  return fetch(`${url}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(body),
  })
}

/** Puts one JSON body with the bearer header of one token. */
async function putAs(url, path, body, token) {
  return fetch(`${url}${path}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(body),
  })
}

/** Sends one GET with the bearer header of one token. */
async function getAs(url, path, token) {
  return fetch(`${url}${path}`, { headers: authHeaders(token) })
}

function assertValidPieceIds(value) {
  assert.equal(typeof value, 'string')
  const pieceIds = decodePieceIds(value)
  assert.ok(pieceIds.length >= 2)
  assert.ok(
    pieceIds.every((pieceId) =>
      PIECE_CATALOG.some((piece) => piece.id === pieceId),
    ),
  )
  return pieceIds
}

/** Returns the settled cells of one compact game or session body. */
function occupiedCells(body) {
  return decodeBoardCells(body.width, body.height, body.cells)
    .rows.flat()
    .filter((cell) => cell.isOccupied)
}

/** Asserts a body holds the compact board fields and no snapshot field. */
function assertCompactBoard(body) {
  assert.equal('board' in body, false)
  assert.equal(typeof body.cells, 'string')
  assert.equal('rows' in body, false)
}

function zeroPieceCounts() {
  return Object.fromEntries(PIECE_CATALOG.map((piece) => [piece.key, 0]))
}

function assertOpeningSession(session, gameId, userId) {
  assertUuidV7(session.id)
  assert.equal(session.userId, userId)
  assert.equal(session.gameId, gameId)
  assert.equal(session.status, 'active')
  assert.equal('sessionId' in session, false)
  assertCompactBoard(session)
  assert.deepEqual([session.width, session.height], [12, 22])
  assert.equal(occupiedCells(session).length, 0)
  assert.deepEqual(session.statistics, {
    score: 0,
    level: 1,
    clearedLines: 0,
    blocks: 0,
    actions: { moves: 0, rotates: 0, drops: 0 },
    pieceCounts: zeroPieceCounts(),
  })
  assert.deepEqual(session.activePiece.origin, { row: 1, column: 6 })
  assert.equal(session.activePiece.angle, 0)
  assert.equal(session.nextPieceIndex, 1)
  assert.ok(
    PIECE_CATALOG.some((piece) => piece.key === session.activePiece.key),
  )
  assert.ok(PIECE_CATALOG.some((piece) => piece.key === session.nextPieceKey))
}

test('PentixServer starts successfully', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    assert.match(handle.url, /^http:\/\/127\.0\.0\.1:\d+$/)
  })
})

test('POST /games initializes independent games', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const firstResponse = await post(handle.url, apiPath('/games'))
    const firstGame = await firstResponse.json()
    const secondResponse = await post(handle.url, apiPath('/games'), {
      name: 'Evening game',
    })
    const secondGame = await secondResponse.json()

    assert.equal(firstResponse.status, 201)
    assert.equal(
      firstResponse.headers.get('content-type'),
      JSON_CONTENT_TYPE,
    )
    assertUuidV7(firstGame.id)
    assert.equal(firstGame.name, '')
    assertCompactBoard(firstGame)
    assert.deepEqual([firstGame.width, firstGame.height], [12, 22])
    assert.equal(occupiedCells(firstGame).length, 0)
    assertValidPieceIds(firstGame.pieceIds)
    assert.deepEqual(
      decodePieceIds(firstGame.availablePieceIds),
      PIECE_CATALOG.map((piece) => piece.id),
    )

    assert.equal(secondResponse.status, 201)
    assertUuidV7(secondGame.id)
    assert.notEqual(secondGame.id, firstGame.id)
    assert.equal(secondGame.name, 'Evening game')
    assertCompactBoard(secondGame)
    const secondPieceIds = assertValidPieceIds(secondGame.pieceIds)
    const secondAvailablePieceIds = decodePieceIds(
      secondGame.availablePieceIds,
    )
    assert.ok(
      secondPieceIds.every((pieceId) => secondAvailablePieceIds.includes(pieceId)),
    )
  })
})

test('POST /games validates its optional JSON body', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    for (const body of [
      '{invalid-json',
      JSON.stringify([]),
      JSON.stringify({ name: 42 }),
    ]) {
      const response = await post(handle.url, apiPath('/games'), body)

      await assertRejection(response, 400)
    }
  })
})

test('POST /games trims supplied names', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const trimmedResponse = await post(handle.url, apiPath('/games'), {
      name: '  Evening game  ',
    })
    const trimmedGame = await trimmedResponse.json()
    const blankResponse = await post(handle.url, apiPath('/games'), { name: '   ' })
    const blankGame = await blankResponse.json()

    assert.equal(trimmedResponse.status, 201)
    assert.equal(trimmedGame.name, 'Evening game')
    assert.equal(blankResponse.status, 201)
    assert.equal(blankGame.name, '')
  })
})

test('POST /games rejects oversized JSON bodies and keeps serving', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const oversizedBody = JSON.stringify({
      name: 'x'.repeat(1024 * 1024 + 16),
    })
    const oversizedResponse = await post(handle.url, apiPath('/games'), oversizedBody)

    await assertRejection(oversizedResponse, 400)

    const followUpResponse = await post(handle.url, apiPath('/games'))
    assert.equal(followUpResponse.status, 201)
  })
})

test('POST /game-sessions creates a session with a new game by default', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const user = await createTestUser(handle)
    const response = await post(handle.url, apiPath('/game-sessions'), {
      userId: user.id,
    })
    const session = await response.json()

    assert.equal(response.status, 201)
    assert.equal(
      response.headers.get('content-type'),
      JSON_CONTENT_TYPE,
    )
    assertOpeningSession(session, session.gameId, user.id)
    assertUuidV7(session.gameId)
  })
})

test('POST /game-sessions reuses an existing game', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const user = await createTestUser(handle)
    const gameResponse = await post(handle.url, apiPath('/games'))
    const game = await gameResponse.json()
    const sessionResponse = await post(handle.url, apiPath('/game-sessions'), {
      userId: user.id,
      gameId: game.id,
    })
    const session = await sessionResponse.json()

    assert.equal(sessionResponse.status, 201)
    assertOpeningSession(session, game.id, user.id)
    const gamePieceIds = decodePieceIds(game.pieceIds)
    assert.equal(
      session.activePiece.key,
      PIECE_CATALOG.find((piece) => piece.id === gamePieceIds[0]).key,
    )
    assert.equal(
      session.nextPieceKey,
      PIECE_CATALOG.find((piece) => piece.id === gamePieceIds[1]).key,
    )
  })
})

test('POST /game-sessions treats null and empty game IDs as absent', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const user = await createTestUser(handle)
    for (const body of [
      { userId: user.id, gameId: null },
      { userId: user.id, gameId: '   ' },
    ]) {
      const response = await post(handle.url, apiPath('/game-sessions'), body)
      const session = await response.json()

      assert.equal(response.status, 201)
      assertOpeningSession(session, session.gameId, user.id)
      assertUuidV7(session.gameId)
    }
  })
})

test('POST /game-sessions creates distinct independent sessions', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const user = await createTestUser(handle)
    const firstResponse = await post(handle.url, apiPath('/game-sessions'), {
      userId: user.id,
    })
    const secondResponse = await post(handle.url, apiPath('/game-sessions'), {
      userId: user.id,
    })
    const firstSession = await firstResponse.json()
    const secondSession = await secondResponse.json()

    assert.notEqual(firstSession.id, secondSession.id)
    assert.notEqual(firstSession.gameId, secondSession.gameId)
    assert.equal(occupiedCells(firstSession).length, 0)
    assert.equal(occupiedCells(secondSession).length, 0)
  })
})

test('POST /game-sessions validates body, user, and game identity', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const invalidBodies = [
      '{invalid-json',
      JSON.stringify([]),
      JSON.stringify({ gameId: 42 }),
      JSON.stringify({ gameId: 'not-a-uuid' }),
      JSON.stringify({ gameId: '018cc251-f400-4000-8000-000000000000' }),
      JSON.stringify({}),
      JSON.stringify({ userId: null }),
      JSON.stringify({ userId: 42 }),
      JSON.stringify({ userId: 'not-a-uuid' }),
    ]

    for (const body of invalidBodies) {
      const response = await post(handle.url, apiPath('/game-sessions'), body)
      assert.equal(response.status, 400)
    }

    const user = await createTestUser(handle)

    const unknownUserResponse = await post(handle.url, apiPath('/game-sessions'), {
      userId: UNKNOWN_UUID_V7,
    })
    assert.equal(unknownUserResponse.status, 404)

    const unknownGameResponse = await post(handle.url, apiPath('/game-sessions'), {
      userId: user.id,
      gameId: UNKNOWN_UUID_V7,
    })
    assert.equal(unknownGameResponse.status, 404)
  })
})

test('POST next-piece promotes the preview and advances retained state', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const user = await createTestUser(handle)
    const sessionResponse = await post(handle.url, apiPath('/game-sessions'), {
      userId: user.id,
    })
    const session = await sessionResponse.json()

    const firstResponse = await post(
      handle.url,
      apiPath(`/game-sessions/${session.id}/next-piece`),
    )
    const firstAdvance = await firstResponse.json()

    assert.equal(firstResponse.status, 200)
    assert.equal(firstAdvance.id, session.id)
    assert.equal(firstAdvance.gameId, session.gameId)
    assert.equal(firstAdvance.userId, user.id)
    assert.equal(firstAdvance.activePiece.key, session.nextPieceKey)
    assert.equal(firstAdvance.activePiece.angle, 0)
    assert.deepEqual(firstAdvance.activePiece.origin, {
      row: 1,
      column: 6,
    })
    assert.equal(firstAdvance.nextPieceIndex, 2)
    assert.ok(
      PIECE_CATALOG.some(
        (piece) => piece.key === firstAdvance.nextPieceKey,
      ),
    )
    assert.deepEqual(firstAdvance.statistics, session.statistics)
    assert.deepEqual(firstAdvance.board, session.board)

    const secondResponse = await post(
      handle.url,
      apiPath(`/game-sessions/${session.id}/next-piece`),
    )
    const secondAdvance = await secondResponse.json()

    assert.equal(secondResponse.status, 200)
    assert.equal(secondAdvance.activePiece.key, firstAdvance.nextPieceKey)
    assert.equal(secondAdvance.nextPieceIndex, 3)
  })
})

test('POST next-piece rejects malformed and unknown session IDs', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const malformedResponse = await post(
      handle.url,
      apiPath('/game-sessions/not-a-uuid/next-piece'),
    )
    const unknownResponse = await post(
      handle.url,
      apiPath(`/game-sessions/${UNKNOWN_UUID_V7}/next-piece`),
    )

    assert.equal(malformedResponse.status, 400)
    assert.equal(unknownResponse.status, 404)
  })
})

test('sessions sharing one game advance independently', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const user = await createTestUser(handle)
    const game = await (await post(handle.url, apiPath('/games'))).json()
    const firstSession = await (
      await post(handle.url, apiPath('/game-sessions'), {
        userId: user.id,
        gameId: game.id,
      })
    ).json()
    const secondSession = await (
      await post(handle.url, apiPath('/game-sessions'), {
        userId: user.id,
        gameId: game.id,
      })
    ).json()

    assert.equal(firstSession.gameId, game.id)
    assert.equal(secondSession.gameId, game.id)
    assert.equal(firstSession.activePiece.key, secondSession.activePiece.key)
    assert.equal(firstSession.nextPieceKey, secondSession.nextPieceKey)

    const firstAdvance = await (
      await post(handle.url, apiPath(`/game-sessions/${firstSession.id}/next-piece`))
    ).json()
    const secondAdvance = await (
      await post(handle.url, apiPath(`/game-sessions/${secondSession.id}/next-piece`))
    ).json()

    assert.equal(firstAdvance.nextPieceIndex, 2)
    assert.equal(secondAdvance.nextPieceIndex, 2)
    assert.equal(firstAdvance.activePiece.key, firstSession.nextPieceKey)
    assert.equal(secondAdvance.activePiece.key, secondSession.nextPieceKey)
    assert.equal(firstAdvance.nextPieceKey, secondAdvance.nextPieceKey)
  })
})

test('server context makes identities and piece selection deterministic', async () => {
  const createdIds = [
    '018cc251-f400-7000-8000-000000000001',
    '018cc251-f400-7000-8000-000000000002',
    '018cc251-f400-7000-8000-000000000003',
    '018cc251-f400-7000-8000-000000000004',
    '018cc251-f400-7000-8000-000000000005',
  ]
  await withServerContext(
    {
      createId: () => createdIds.shift(),
      selectPieceId: () => 3,
      demoEngines: [],
    },
    async (handle) => {
      const user = await (await post(handle.url, apiPath('/users'), { name: 'Ada' })).json()
      const game = await (await post(handle.url, apiPath('/games'))).json()
      const newGameSession = await (
        await post(handle.url, apiPath('/game-sessions'), { userId: user.id })
      ).json()
      const reusedGameSession = await (
        await post(handle.url, apiPath('/game-sessions'), {
          userId: user.id,
          gameId: game.id,
        })
      ).json()

      assert.equal(user.id, '018cc251-f400-7000-8000-000000000001')
      assert.equal(game.id, '018cc251-f400-7000-8000-000000000002')
      assert.deepEqual(decodePieceIds(game.pieceIds), [3, 3])
      assert.equal(newGameSession.id, '018cc251-f400-7000-8000-000000000004')
      assert.equal(newGameSession.gameId, '018cc251-f400-7000-8000-000000000003')
      assert.equal(newGameSession.userId, user.id)
      assert.equal(reusedGameSession.id, '018cc251-f400-7000-8000-000000000005')
      assert.equal(reusedGameSession.gameId, game.id)
      assert.equal(reusedGameSession.userId, user.id)
      assert.equal(reusedGameSession.activePiece.key, '3Corner')
      assert.equal(reusedGameSession.nextPieceKey, '3Corner')

      const advanced = await (
        await post(handle.url, apiPath(`/game-sessions/${reusedGameSession.id}/next-piece`))
      ).json()

      assert.equal(advanced.activePiece.key, '3Corner')
      assert.equal(advanced.nextPieceKey, '3Corner')
      assert.equal(advanced.nextPieceIndex, 2)
    },
  )
})

test('games and sessions are scoped to their server instance', async () => {
  const firstHandle = await startTestServer()
  const secondHandle = await startTestServer()

  try {
    const gameResponse = await post(firstHandle.url, apiPath('/games'))
    const game = await gameResponse.json()
    const user = await createTestUser(secondHandle)
    const sessionResponse = await post(secondHandle.url, apiPath('/game-sessions'), {
      userId: user.id,
      gameId: game.id,
    })

    assert.equal(sessionResponse.status, 404)
  } finally {
    await firstHandle.close()
    await secondHandle.close()
  }
})

test('POST /users creates and retains a user', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const response = await post(handle.url, apiPath('/users'), { name: '  Ada  ' })
    const user = await response.json()

    assert.equal(response.status, 201)
    assert.equal(
      response.headers.get('content-type'),
      JSON_CONTENT_TYPE,
    )
    assertUuidV7(user.id)
    assert.equal(user.name, 'Ada')
  })
})

test('POST /users validates its name', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    for (const body of [
      '{invalid-json',
      JSON.stringify([]),
      JSON.stringify({}),
      JSON.stringify({ name: 42 }),
      JSON.stringify({ name: '' }),
      JSON.stringify({ name: '   ' }),
    ]) {
      const response = await post(handle.url, apiPath('/users'), body)
      assert.equal(response.status, 400)
    }
  })
})

test('POST /users rejects duplicate names case-insensitively', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    await createTestUser(handle, 'Ada')
    const duplicateResponse = await post(handle.url, apiPath('/users'), {
      name: '  ada  ',
    })

    assert.equal(duplicateResponse.status, 409)

    const listResponse = await fetch(apiUrl(handle.url, '/users'))
    const payload = await listResponse.json()
    assert.equal(
      payload.users.filter((user) => user.type === 'human').length,
      1,
    )
  })
})

test('GET /users lists retained human and AI users', async () => {
  const engineCount = demoEngineRegistry.list().length
  await withServerHandle(() => startTestServer(), async (handle) => {
    const seededResponse = await fetch(apiUrl(handle.url, '/users'))
    const seededPayload = await seededResponse.json()
    assert.equal(seededResponse.status, 200)
    assert.equal(seededPayload.users.length, engineCount)
    assert.equal(
      seededPayload.users.every((user) => user.type === 'ai'),
      true,
    )
    assert.deepEqual(
      seededPayload.users.map((user) => user.engineId),
      demoEngineRegistry.list().map((engine) => engine.id),
    )

    await createTestUser(handle, 'Ada')
    await createTestUser(handle, 'Grace')

    const listResponse = await fetch(apiUrl(handle.url, '/users'))
    const payload = await listResponse.json()
    assert.equal(listResponse.status, 200)
    assert.equal(
      payload.users.filter((user) => user.type === 'human').length,
      2,
    )
    assert.deepEqual(
      payload.users
        .filter((user) => user.type === 'human')
        .map((user) => user.name)
        .sort(),
      ['Ada', 'Grace'],
    )
  })
})

test('GET /users/{id} returns a user or rejects invalid ids', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const user = await createTestUser(handle, 'Ada')

    const foundResponse = await fetch(apiUrl(handle.url, `/users/${user.id}`))
    assert.equal(foundResponse.status, 200)
    assert.deepEqual(await foundResponse.json(), user)

    const malformedResponse = await fetch(apiUrl(handle.url, '/users/not-a-uuid'))
    assert.equal(malformedResponse.status, 400)

    const unknownResponse = await fetch(apiUrl(handle.url, `/users/${UNKNOWN_UUID_V7}`))
    assert.equal(unknownResponse.status, 404)
  })
})

test('every user JSON answer carries isAdmin and creates a non-admin', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const createdResponse = await post(handle.url, apiPath('/users'), {
      name: 'Ada',
      isAdmin: true,
    })
    assert.equal(createdResponse.status, 201)
    const created = await createdResponse.json()
    assert.equal(created.isAdmin, false)

    const foundResponse = await fetch(apiUrl(handle.url, `/users/${created.id}`))
    assert.equal(foundResponse.status, 200)
    assert.equal((await foundResponse.json()).isAdmin, false)

    const listResponse = await fetch(apiUrl(handle.url, '/users'))
    assert.equal(listResponse.status, 200)
    const listed = await listResponse.json()
    assert.equal(listed.users.every((user) => user.isAdmin === false), true)

    const registered = await registerTestAccount(handle, 'Grace')
    assert.equal(registered.user.isAdmin, false)

    const sessionResponse = await getAs(
      handle.url,
      apiPath('/auth/session'),
      registered.token,
    )
    assert.equal(sessionResponse.status, 200)
    assert.equal((await sessionResponse.json()).user.isAdmin, false)

    const loginResponse = await post(handle.url, apiPath('/auth/login'), {
      name: 'Grace',
      password: 'correct horse',
    })
    assert.equal(loginResponse.status, 200)
    assert.equal((await loginResponse.json()).user.isAdmin, false)
  })
})

test('user settings start as the empty object', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const session = await registerTestAccount(handle, 'Ada')

    const response = await getAs(
      handle.url,
      apiPath(`/users/${session.user.id}/settings`),
      session.token,
    )
    assert.equal(response.status, 200)
    const body = UserSettingsResponseSchema.parse(await response.json())
    assert.deepEqual(body, { settings: {}, updated: null })
  })
})

test('a user reads and replaces its own settings', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const session = await registerTestAccount(handle, 'Ada')
    const document = {
      highScores: { showAi: true },
      game: {
        rotateDirection: 'clockwise',
        startingLevel: 3,
        showNextPiece: true,
        demoEngines: ['delphi5', 'gemini-4-argon-high', 'kimi-k3-1-pro-max'],
      },
    }

    const replaceResponse = await putAs(
      handle.url,
      apiPath(`/users/${session.user.id}/settings`),
      { settings: document },
      session.token,
    )
    assert.equal(replaceResponse.status, 200)
    const replaced = UserSettingsResponseSchema.parse(
      await replaceResponse.json(),
    )
    assert.deepEqual(replaced.settings, document)
    assert.ok(isUtcDate(replaced.updated))
    UserSettingsSchema.parse(replaced.settings)

    const readResponse = await getAs(
      handle.url,
      apiPath(`/users/${session.user.id}/settings`),
      session.token,
    )
    assert.equal(readResponse.status, 200)
    const readBody = UserSettingsResponseSchema.parse(await readResponse.json())
    assert.deepEqual(readBody.settings, document)
    assert.equal(readBody.updated, replaced.updated)

    const loginResponse = await post(handle.url, apiPath('/auth/login'), {
      name: 'Ada',
      password: 'correct horse',
    })
    assert.equal(loginResponse.status, 200)

    const userResponse = await fetch(
      apiUrl(handle.url, `/users/${session.user.id}`),
    )
    assert.equal(userResponse.status, 200)
    assert.deepEqual(await userResponse.json(), session.user)
  })
})

test('an empty demo engine list is accepted', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const session = await registerTestAccount(handle, 'Ada')
    const path = apiPath(`/users/${session.user.id}/settings`)
    const document = { game: { demoEngines: [] } }

    const response = await putAs(handle.url, path, { settings: document }, session.token)
    assert.equal(response.status, 200)
    const body = UserSettingsResponseSchema.parse(await response.json())
    assert.deepEqual(body.settings, document)
  })
})

test('a guest and a different user cannot read or replace settings', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const ada = await registerTestAccount(handle, 'Ada')
    const bob = await registerTestAccount(handle, 'Bob')
    const adaPath = apiPath(`/users/${ada.user.id}/settings`)
    const bobPath = apiPath(`/users/${bob.user.id}/settings`)

    assert.equal((await fetch(`${handle.url}${adaPath}`)).status, 401)
    assert.equal(
      (
        await fetch(`${handle.url}${adaPath}`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ settings: {} }),
        })
      ).status,
      401,
    )

    assert.equal((await getAs(handle.url, bobPath, ada.token)).status, 403)
    assert.equal(
      (
        await putAs(
          handle.url,
          bobPath,
          { settings: { game: { startingLevel: 2 } } },
          ada.token,
        )
      ).status,
      403,
    )

    const bobRead = await getAs(handle.url, bobPath, bob.token)
    assert.deepEqual(await bobRead.json(), { settings: {}, updated: null })
  })
})

test('a settings request rejects an invalid document and writes nothing', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const session = await registerTestAccount(handle, 'Ada')
    const path = apiPath(`/users/${session.user.id}/settings`)

    for (const body of [
      '[]',
      '{}',
      JSON.stringify({ settings: [] }),
      JSON.stringify({ settings: { game: { startingLevel: 10 } } }),
      JSON.stringify({ settings: { game: { softDrop: true } } }),
      JSON.stringify({ settings: { highScores: { showAi: 'yes' } } }),
      JSON.stringify({ settings: { game: { rotateDirection: 'sideways' } } }),
      JSON.stringify({ settings: { game: { demoEngines: 'gemini' } } }),
      JSON.stringify({
        settings: { game: { demoEngines: ['missing-engine'] } },
      }),
      JSON.stringify({
        settings: {
          game: {
            demoEngines: ['gemini-4-argon-high', 'gemini-4-argon-high'],
          },
        },
      }),
      JSON.stringify({ settings: { game: { demoEngines: ['pentix'] } } }),
      JSON.stringify({ settings: { game: { demoEngines: ['random'] } } }),
      JSON.stringify({
        settings: {
          game: {
            demoEngines: demoEngineAvailableIds(),
          },
        },
      }),
    ]) {
      const response = await fetch(`${handle.url}${path}`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          ...authHeaders(session.token),
        },
        body,
      })
      assert.equal(response.status, 400, body)
      ErrorResponseSchema.parse(await response.json())
    }

    const readResponse = await getAs(handle.url, path, session.token)
    assert.deepEqual(await readResponse.json(), { settings: {}, updated: null })

    const malformed = await getAs(
      handle.url,
      apiPath('/users/not-a-uuid/settings'),
      session.token,
    )
    assert.equal(malformed.status, 400)
  })
})

test('the empty object resets every stored setting', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const session = await registerTestAccount(handle, 'Ada')
    const path = apiPath(`/users/${session.user.id}/settings`)

    await putAs(
      handle.url,
      path,
      { settings: { highScores: { showAi: true } } },
      session.token,
    )
    const reset = await putAs(
      handle.url,
      path,
      { settings: {} },
      session.token,
    )
    assert.equal(reset.status, 200)
    const resetBody = UserSettingsResponseSchema.parse(await reset.json())
    assert.deepEqual(resetBody.settings, {})
    assert.ok(isUtcDate(resetBody.updated))
  })
})

test('user settings survive a restart', async () => {
  const temp = await createTempDataFile()
  const document = {
    highScores: { showAi: true },
    game: { rotateDirection: 'clockwise', startingLevel: 4 },
  }
  let session
  const first = createSqliteStorage({ dataFile: temp.dataFile })

  try {
    await withServerContext({ storage: first }, async (handle) => {
      session = await registerTestAccount(handle, 'Ada')
      const response = await putAs(
        handle.url,
        apiPath(`/users/${session.user.id}/settings`),
        { settings: document },
        session.token,
      )
      assert.equal(response.status, 200)
    })
  } finally {
    first.close()
  }

  const second = createSqliteStorage({ dataFile: temp.dataFile })

  try {
    await withServerContext({ storage: second }, async (handle) => {
      const response = await getAs(
        handle.url,
        apiPath(`/users/${session.user.id}/settings`),
        session.token,
      )
      assert.equal(response.status, 200)
      const body = UserSettingsResponseSchema.parse(await response.json())
      assert.deepEqual(body.settings, document)
      assert.ok(isUtcDate(body.updated))
    })
  } finally {
    second.close()
  }
})

test('user settings repositories round-trip and replace', async () => {
  const firstSnapshot = {
    settings: { game: { startingLevel: 3 } },
    updated: '2026-12-08T10:00:00.000Z',
  }
  const secondSnapshot = {
    settings: {
      highScores: { showAi: true },
      game: { rotateDirection: 'clockwise' },
    },
    updated: '2026-12-08T11:00:00.000Z',
  }

  const memory = createInMemoryStorage()
  try {
    assert.equal(await memory.userSettings.findByUserId('user-1'), undefined)
    await memory.userSettings.save('user-1', firstSnapshot)
    assert.deepEqual(
      await memory.userSettings.findByUserId('user-1'),
      firstSnapshot,
    )
    await memory.userSettings.save('user-1', secondSnapshot)
    assert.deepEqual(
      await memory.userSettings.findByUserId('user-1'),
      secondSnapshot,
    )
  } finally {
    memory.close()
  }

  const temp = await createTempDataFile()
  const sqlite = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    assert.equal(await sqlite.userSettings.findByUserId('user-1'), undefined)
    await sqlite.userSettings.save('user-1', firstSnapshot)
    assert.deepEqual(
      await sqlite.userSettings.findByUserId('user-1'),
      firstSnapshot,
    )
    await sqlite.userSettings.save('user-1', secondSnapshot)
    assert.deepEqual(
      await sqlite.userSettings.findByUserId('user-1'),
      secondSnapshot,
    )
  } finally {
    sqlite.close()
  }
})

test('the settings service records each clock value', async () => {
  const storage = createInMemoryStorage()
  let now = new Date('2026-12-08T10:00:00.000Z')
  const service = new UserSettingsService({
    repository: storage.userSettings,
    clock: () => now,
  })

  try {
    assert.deepEqual(await service.read('user-1'), {
      settings: {},
      updated: null,
    })

    const first = await service.replace('user-1', {
      game: { startingLevel: 3 },
    })
    assert.equal(first.updated, '2026-12-08T10:00:00.000Z')

    now = new Date('2026-12-08T11:00:00.000Z')
    const second = await service.replace('user-1', {
      game: { startingLevel: 4 },
    })
    assert.equal(second.updated, '2026-12-08T11:00:00.000Z')
    assert.deepEqual(await service.read('user-1'), second)
  } finally {
    storage.close()
  }
})

test('PentixServer returns valid IPv6 URLs', async (t) => {
  let handle

  try {
    handle = await startPentixServer({
      host: '::1',
      port: 0,
    })
  } catch (error) {
    if (error?.code === 'EADDRNOTAVAIL' || error?.code === 'EAFNOSUPPORT') {
      t.skip('IPv6 loopback is unavailable in this environment')
      return
    }

    throw error
  }

  try {
    assert.match(handle.url, /^http:\/\/\[[^\]]+\]:\d+$/)

    const response = await fetch(handle.url)
    assert.equal(response.status, 404)
  } finally {
    await handle.close()
  }
})

test('the removed gameplay action paths answer 404', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const user = await createTestUser(handle)
    const session = await (
      await post(handle.url, apiPath('/game-sessions'), { userId: user.id })
    ).json()

    for (const action of ['move', 'rotate', 'tick', 'drop']) {
      const response = await post(
        handle.url,
        apiPath(`/game-sessions/${session.id}/${action}`),
        { direction: 'right' },
      )
      assert.equal(response.status, 404)
    }
      })
    })

    /** The temporary data directories that the sweep removes after the file runs. */
    const tempDataDirectories = []

    test.after(async () => {
      for (const directory of tempDataDirectories.splice(0)) {
        await rm(directory, { recursive: true, force: true })
      }
    })

    /** Creates one temporary data directory and hands over its data file path. */
    async function createTempDataFile() {
      const directory = await mkdtemp(path.join(tmpdir(), 'pentix-storage-'))
      tempDataDirectories.push(directory)

      return {
        directory,
        dataFile: path.join(directory, 'pentix.db'),
      }
    }

    test('in-memory storage keeps nothing across instances', async () => {
      const storage = createInMemoryStorage()
      const user = createUser({ id: uuidv7(), name: 'Ada' })
      await storage.users.create(user)

      assert.deepEqual(await storage.users.load(), { users: [user] })

      const other = createInMemoryStorage()
      try {
        assert.deepEqual(await other.users.load(), { users: [] })
        assert.deepEqual(await other.games.load(), { games: [] })
        assert.deepEqual(await other.sessions.load(), { sessions: [], results: [] })
      } finally {
        storage.close()
        other.close()
      }
})

test('SQLite repositories round-trip users, games, and session logs', async () => {
  const temp = await createTempDataFile()
  const game = createPentixGame({
    id: uuidv7(),
    name: 'Round trip',
    selectPieceId: () => 3,
  })
  const extendedGame = {
    ...game,
    pieceIds: [...game.pieceIds, 5],
  }
  const user = createUser({ id: uuidv7(), name: 'Ada' })
  const log = {
    sessionId: uuidv7(),
    userId: user.id,
    gameId: game.id,
    pieces: [{ pieceId: 3, actions: 'RC' }],
  }

  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await storage.users.create(user)
    await storage.games.create(game)
    await storage.sessions.create(log)
    await storage.games.save(extendedGame)
  } finally {
    storage.close()
  }

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    assert.deepEqual(await reopened.users.load(), { users: [user] })
    assert.deepEqual(await reopened.users.findById(user.id), user)
    assert.deepEqual(await reopened.users.list(), [user])

    const games = await reopened.games.load()
    assert.deepEqual(games, { games: [extendedGame] })
    assert.deepEqual(await reopened.games.findById(game.id), extendedGame)
    // the piece sequence survives as one ordered field
    assert.deepEqual(games.games[0].pieceIds, extendedGame.pieceIds)

    // sessions are stored as piece ID + ordered actions (not a full snapshot)
    const sessions = await reopened.sessions.load()
    assert.deepEqual(sessions, { sessions: [log], results: [] })
  } finally {
    reopened.close()
  }
})
test('a repository delete drops one session log and one score row', async () => {
  const temp = await createTempDataFile()
  const inMemory = createInMemoryStorage()
  const sqlite = createSqliteStorage({ dataFile: temp.dataFile })

  const user = createUser({ id: uuidv7(), name: 'Ada' })
  const game = createPentixGame({
    id: uuidv7(),
    name: 'Delete',
    selectPieceId: () => 3,
  })
  const firstLog = {
    sessionId: uuidv7(),
    userId: user.id,
    gameId: game.id,
    pieces: [{ pieceId: 3, actions: 'H' }],
  }
  const secondLog = {
    sessionId: uuidv7(),
    userId: user.id,
    gameId: game.id,
    pieces: [{ pieceId: 3, actions: 'L' }],
  }
  const firstRow = {
    sessionId: firstLog.sessionId,
    userId: user.id,
    name: 'Ada',
    type: 'human',
    score: 900,
    achievedAt: '2026-11-28T10:15:00.000Z',
  }
  const secondRow = { ...firstRow, sessionId: secondLog.sessionId, score: 800 }

  const stores = [inMemory, sqlite]
  try {
    for (const storage of stores) {
      await storage.users.create(user)
      await storage.games.create(game)
      await storage.sessions.create(firstLog)
      await storage.sessions.create(secondLog)
      await storage.highScores.submit(firstRow, HIGH_SCORE_TABLE_SIZE)
      await storage.highScores.submit(secondRow, HIGH_SCORE_TABLE_SIZE)
    }

    for (const storage of stores) {
      await storage.sessions.delete(firstLog.sessionId)
      await storage.highScores.delete(firstLog.sessionId)

      // an absent id answers without an error
      await storage.sessions.delete(uuidv7())
      await storage.highScores.delete(uuidv7())
    }

    for (const storage of stores) {
      assert.deepEqual(await storage.sessions.load(), {
        sessions: [secondLog],
        results: [],
      })
      const rows = await storage.highScores.load()
      assert.deepEqual(
        rows.entries.map((entry) => entry.sessionId),
        [secondLog.sessionId],
      )
    }
  } finally {
    inMemory.close()
    sqlite.close()
  }

  const raw = new DatabaseSync(temp.dataFile)
  try {
    assert.equal(
      raw.prepare('PRAGMA user_version').get().user_version,
      STORAGE_SCHEMA_VERSION,
    )
  } finally {
    raw.close()
  }
})

test('a new SQLite file uses WAL and normal synchronization', async () => {
  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })

  try {
    assert.deepEqual(storage.pragmas(), {
      journalMode: 'wal',
      synchronous: 1,
    })

    const database = new DatabaseSync(temp.dataFile)
    try {
      assert.equal(
        database.prepare('PRAGMA journal_mode').get().journal_mode,
        'wal',
      )
    } finally {
      database.close()
    }
  } finally {
    storage.close()
  }
})

test('a reopen keeps the WAL settings and the saved rows', async () => {
  const temp = await createTempDataFile()
  const game = createPentixGame({
    id: uuidv7(),
    name: 'WAL round trip',
    selectPieceId: () => 3,
  })
  const log = {
    sessionId: uuidv7(),
    userId: uuidv7(),
    gameId: game.id,
    level: 9,
    seedColumn: 4,
    pieces: [{ pieceId: 3, actions: 'HT' }],
  }

  const first = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await first.games.create(game)
    await first.sessions.create(log)
    assert.deepEqual(first.pragmas(), {
      journalMode: 'wal',
      synchronous: 1,
    })
  } finally {
    first.close()
  }

  const second = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    assert.deepEqual(second.pragmas(), {
      journalMode: 'wal',
      synchronous: 1,
    })
    assert.deepEqual(await second.games.load(), { games: [game] })
    assert.deepEqual(await second.sessions.load(), {
      sessions: [log],
      results: [],
    })
  } finally {
    second.close()
  }
})

test('an older rollback-journal file moves to WAL and keeps its rows', async () => {
  const temp = await createTempDataFile()
  const userId = uuidv7()
  const database = new DatabaseSync(temp.dataFile)
  database.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'human',
      engine_id TEXT,
      password_hash TEXT,
      is_admin INTEGER NOT NULL DEFAULT 0
    );
  `)
  database.prepare('INSERT INTO users (id, name) VALUES (?, ?)').run(userId, 'Ada')
  assert.equal(
    database.prepare('PRAGMA journal_mode').get().journal_mode,
    'delete',
  )
  database.close()

  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    assert.equal(storage.pragmas().journalMode, 'wal')
    assert.deepEqual((await storage.users.load()).users, [
      { id: userId, name: 'Ada', type: 'human', isAdmin: false },
    ])
  } finally {
    storage.close()
  }
})



test('a created user, game, and session survive a server restart with SQLite storage', async () => {
  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  const first = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 3 },
  })

  let user
  let session
  try {
    user = await createTestUser(first, 'Grace')
    session = await (
      await post(first.url, apiPath('/game-sessions'), { userId: user.id })
    ).json()
  } finally {
    await first.close()
    storage.close()
  }

  const reopenedStorage = createSqliteStorage({ dataFile: temp.dataFile })
  const second = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage: reopenedStorage, selectPieceId: () => 3 },
  })

  try {
    const usersResponse = await fetch(apiUrl(second.url, '/users'))
    assert.equal(usersResponse.status, 200)
    const listedUsers = await usersResponse.json()
    assert.deepEqual(
      listedUsers.users.filter((entry) => entry.type === 'human'),
      [user],
    )

    const userResponse = await fetch(apiUrl(second.url, `/users/${user.id}`))
    assert.deepEqual(await userResponse.json(), user)

    const storedLog = (await reopenedStorage.sessions.load()).sessions.find(
      (entry) => entry.sessionId === session.id,
    )
    assert.ok(storedLog)
    assert.equal(storedLog.gameId, session.gameId)
    assert.equal(storedLog.userId, user.id)
    const storedGame = (await reopenedStorage.games.load()).games.find(
      (entry) => entry.id === session.gameId,
    )
    assert.ok(storedGame)
    assert.equal(storedGame.id, session.gameId)
  } finally {
    await second.close()
    reopenedStorage.close()
  }
})

test('a missing database file starts empty', async () => {
  const temp = await createTempDataFile()
  const dataFile = path.join(temp.directory, 'nested', 'pentix.db')
  const storage = createSqliteStorage({ dataFile })
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, demoEngines: [] },
  })

  try {
    const response = await fetch(apiUrl(handle.url, '/users'))
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { users: [] })
  } finally {
    await handle.close()
    storage.close()
  }
})

test('a corrupt database file fails startup with a clear error', async () => {
  const temp = await createTempDataFile()

  try {
    await writeFile(temp.dataFile, 'this is not a SQLite database')
    assert.throws(
      () => createSqliteStorage({ dataFile: temp.dataFile }),
      /is not a readable SQLite database/,
    )
    assert.equal(existsSync(temp.dataFile), true)
  } finally {
  }
})

test('SQLite session storage rejects actions outside the alphabet', async () => {
  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })

  try {
    await storage.sessions.create({
      sessionId: uuidv7(),
      userId: 'user-1',
      gameId: 'game-1',
      pieces: [{ pieceId: 3, actions: 'RS' }],
    })
  } finally {
    storage.close()
  }

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await assert.rejects(reopened.sessions.load(), /invalid/)
  } finally {
    reopened.close()
  }
})

// --- Compact game and session rows ------------------------------------------

/** Plays one seeded demo game with a stub engine and one shared piece id. */
function playedSqliteDemo(plan = () => 'HL') {
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 0 })
  const session = createDemoSession({
    id: uuidv7(),
    userId: uuidv7(),
    game,
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn: 0,
  })

  return playDemoSession({
    engine: stubDemoEngine('stub', plan),
    game,
    session,
    selectPieceId: () => 0,
  })
}

test('SQLite stores a game and an AI session result in compact rows', async () => {
  const temp = await createTempDataFile()
  const user = createUser({ id: uuidv7(), name: 'Ada' })
  const played = playedSqliteDemo()
  const result = toGameSessionResult(played.session, {
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn: 0,
  })

  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await storage.users.create(user)
    await storage.games.create(played.game)
    await storage.sessions.saveResult(result)
  } finally {
    storage.close()
  }

  const raw = new DatabaseSync(temp.dataFile)
  try {
    const version = raw.prepare('PRAGMA user_version').get().user_version
    assert.equal(version, STORAGE_SCHEMA_VERSION)
    assert.equal(STORAGE_SCHEMA_VERSION, 6)
    assert.equal(raw.prepare('SELECT is_admin FROM users').get().is_admin, 0)

    const gameRow = raw.prepare('SELECT * FROM games').get()
    assert.deepEqual([gameRow.width, gameRow.height], [12, 22])
    assert.equal(gameRow.board.length, gameRow.width * gameRow.height)
    assert.equal(
      [...gameRow.board].every((character) => /^[01]$/.test(character)),
      true,
    )
    assert.equal(
      [...Buffer.from(gameRow.piece_ids, 'base64')].join(','),
      played.game.pieceIds.join(','),
    )
    assert.equal(
      [...Buffer.from(gameRow.available_piece_ids, 'base64')].join(','),
      played.game.availablePieceIds.join(','),
    )

    const sessionRow = raw.prepare('SELECT * FROM game_sessions').get()
    assert.equal('pieces' in sessionRow, false)
    assert.equal(sessionRow.level, DEFAULT_DEMO_STARTING_LEVEL)
    assert.equal(sessionRow.seed_column, 0)
    assert.equal(sessionRow.actions, '')
    assert.equal(sessionRow.status, 'game-over')
    assert.equal(
      JSON.parse(sessionRow.statistics).score,
      played.session.statistics.score,
    )
  } finally {
    raw.close()
  }

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    assert.deepEqual(await reopened.users.load(), { users: [user] })
    assert.deepEqual(await reopened.games.load(), { games: [played.game] })
    assert.deepEqual(await reopened.sessions.load(), {
      sessions: [],
      results: [result],
    })
  } finally {
    reopened.close()
  }
})

test('a reloaded AI result keeps its statistics without a replay', async () => {
  const temp = await createTempDataFile()
  const played = playedSqliteDemo(() => 'LC')
  const result = toGameSessionResult(played.session, {
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn: 0,
  })

  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await storage.games.create(played.game)
    await storage.sessions.saveResult(result)
  } finally {
    storage.close()
  }

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    const loaded = await reopened.sessions.load()
    assert.deepEqual(loaded.sessions, [])
    assert.deepEqual(loaded.results, [result])
  } finally {
    reopened.close()
  }
})

test('a human session row keeps its ticks and its entries', async () => {
  const temp = await createTempDataFile()
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 0 })
  const log = {
    sessionId: uuidv7(),
    userId: uuidv7(),
    gameId: game.id,
    pieces: [
      { pieceId: 0, actions: 'LTT' },
      { pieceId: 0, actions: 'RC' },
    ],
  }

  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await storage.games.create(game)
    await storage.sessions.create(log)
  } finally {
    storage.close()
  }

  const raw = new DatabaseSync(temp.dataFile)
  try {
    const row = raw.prepare('SELECT actions FROM game_sessions').get()
    assert.equal(row.actions, 'LTT|RC')
  } finally {
    raw.close()
  }

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    assert.deepEqual(await reopened.sessions.load(), {
      sessions: [log],
      results: [],
    })
  } finally {
    reopened.close()
  }
})

test('a session row without its game answers a StorageError', async () => {
  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  storage.close()

  const sessionId = uuidv7()
  const database = new DatabaseSync(temp.dataFile)
  database
    .prepare(
      `INSERT INTO game_sessions (id, user_id, game_id, level, seed_column, actions)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(sessionId, uuidv7(), 'missing-game', 9, 0, 'H')
  database.close()

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await assert.rejects(
      reopened.sessions.load(),
      new RegExp(`game session ${sessionId} whose game missing-game is missing`),
    )
  } finally {
    reopened.close()
  }
})

test('a bad action or too many action strings answers a StorageError', async () => {
  const temp = await createTempDataFile()
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 0 })
  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await storage.games.create(game)
  } finally {
    storage.close()
  }

  const invalidId = uuidv7()
  const first = new DatabaseSync(temp.dataFile)
  first
    .prepare(
      `INSERT INTO game_sessions (id, user_id, game_id, level, seed_column, actions)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(invalidId, uuidv7(), game.id, null, null, 'S')
  first.close()

  const withInvalid = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await assert.rejects(
      withInvalid.sessions.load(),
      new RegExp(`invalid game session ${invalidId} action "S"`),
    )
  } finally {
    withInvalid.close()
  }

  const tooLongId = uuidv7()
  const second = new DatabaseSync(temp.dataFile)
  second.prepare('DELETE FROM game_sessions WHERE id = ?').run(invalidId)
  second
    .prepare(
      `INSERT INTO game_sessions (id, user_id, game_id, level, seed_column, actions)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(tooLongId, uuidv7(), game.id, 9, 0, 'H|H|H')
  second.close()

  const withTooMany = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await assert.rejects(
      withTooMany.sessions.load(),
      new RegExp(`invalid game session ${tooLongId}: 3 action strings`),
    )
  } finally {
    withTooMany.close()
  }
})

test('a corrupt AI statistics value answers a StorageError', async () => {
  const temp = await createTempDataFile()
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 0 })
  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await storage.games.create(game)
  } finally {
    storage.close()
  }

  const sessionId = uuidv7()
  const database = new DatabaseSync(temp.dataFile)
  database
    .prepare(
      `INSERT INTO game_sessions
         (id, user_id, game_id, level, seed_column, actions, status, statistics)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(sessionId, uuidv7(), game.id, 9, 0, '', 'game-over', '{bad')
  database.close()

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await assert.rejects(
      reopened.sessions.load(),
      new RegExp(
        `invalid session statistics value for game session ${sessionId}`,
      ),
    )
  } finally {
    reopened.close()
  }
})

test('SQLite round-trips a credential and a token row', async () => {
  const temp = await createTempDataFile()
  const user = createUser({ id: uuidv7(), name: 'Ada' })
  const passwordHash = await createPasswordHash('correct horse')
  const token = createAuthToken()
  const issuedAt = new Date('2026-12-01T10:00:00.000Z')

  const first = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await first.users.create(user)
    await first.credentials.saveHash(user.id, passwordHash)
    await first.tokens.create({
      id: hashAuthToken(token),
      userId: user.id,
      createdAt: issuedAt.toISOString(),
      expiresAt: '2028-11-30T10:00:00.000Z',
    })
  } finally {
    first.close()
  }

  const second = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    assert.equal(await second.credentials.findHash(user.id), passwordHash)
    const tokens = (await second.tokens.load()).tokens
    assert.equal(tokens.length, 1)
    assert.equal(tokens[0].id, hashAuthToken(token))
    assert.equal(tokens[0].userId, user.id)
    assert.equal(tokens[0].expiresAt, '2028-11-30T10:00:00.000Z')
  } finally {
    second.close()
  }

  const raw = new DatabaseSync(temp.dataFile)
  try {
    const userColumns = raw
      .prepare('PRAGMA table_info(users)')
      .all()
      .map((column) => column.name)
    assert.ok(userColumns.includes('password_hash'))
    const stored = raw.prepare('SELECT password_hash FROM users').get()
    assert.equal(stored.password_hash, passwordHash)
    const row = raw.prepare('SELECT * FROM auth_tokens').get()
    assert.notEqual(row.id, token)
    assert.equal(row.id.length, 64)
  } finally {
    raw.close()
  }
})

test('a server start deletes an expired token row', async () => {
  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  const user = createUser({ id: uuidv7(), name: 'Ada' })
  const expiredToken = createAuthToken()
  const liveToken = createAuthToken()

  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: {
      storage,
      demoEngines: [],
      authClock: () => new Date('2026-12-01T10:00:00.000Z'),
    },
  })

  try {
    await storage.users.create(user)
    await storage.tokens.create({
      id: hashAuthToken(expiredToken),
      userId: user.id,
      createdAt: '2024-01-01T10:00:00.000Z',
      expiresAt: '2026-01-01T10:00:00.000Z',
    })
    await storage.tokens.create({
      id: hashAuthToken(liveToken),
      userId: user.id,
      createdAt: '2026-11-01T10:00:00.000Z',
      expiresAt: '2028-11-01T10:00:00.000Z',
    })

    const restarted = createSqliteStorage({ dataFile: temp.dataFile })
    const secondHandle = await startPentixServer({
      host: '127.0.0.1',
      port: 0,
      context: {
        storage: restarted,
        demoEngines: [],
        authClock: () => new Date('2026-12-01T10:00:00.000Z'),
      },
    })

    try {
      const tokens = (await restarted.tokens.load()).tokens
      assert.deepEqual(
        tokens.map((entry) => entry.id),
        [hashAuthToken(liveToken)],
      )
      assert.equal(
        (await getAs(secondHandle.url, apiPath('/auth/session'), expiredToken))
          .status,
        401,
      )
    } finally {
      await secondHandle.close()
      restarted.close()
    }
  } finally {
    await handle.close()
    storage.close()
  }
})

// --- Authentication ----------------------------------------------------------

test('a password hash carries its salt and checks only its password', async () => {
  const password = 'correct horse battery'
  const first = await createPasswordHash(password)
  const second = await createPasswordHash(password)

  assert.notEqual(first, second)
  assert.match(
    first,
    /^scrypt\$16384\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{86}$/,
  )
  assert.equal(await verifyPassword(password, first), true)
  assert.equal(await verifyPassword('correct horse batterY', first), false)
  assert.equal(await verifyPassword(password, undefined), false)

  for (const stored of ['plain-text', 'scrypt$1$2$3', 'scrypt$16384$8$1$']) {
    assert.equal(await verifyPassword(password, stored), false)
  }
})

test('POST /auth/register creates a user with a credential and signs it in', async () => {
  const storage = createInMemoryStorage()
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, demoEngines: [] },
  })

  try {
    const response = await post(handle.url, apiPath('/auth/register'), {
      name: 'Ada',
      password: 'correct horse',
    })
    assert.equal(response.status, 201)
    const answer = await response.json()

    assert.equal(answer.token.length, AUTH_TOKEN_LENGTH)
    assert.match(answer.token, /^ptx_/)
    assert.match(answer.expiresAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
    assertUuidV7(answer.user.id)
    assert.deepEqual(
      { name: answer.user.name, type: answer.user.type },
      { name: 'Ada', type: 'human' },
    )
    assert.equal('passwordHash' in answer.user, false)
    assert.equal('password_hash' in answer.user, false)

    const users = await (await fetch(`${handle.url}${apiPath('/users')}`)).json()
    assert.ok(users.users.some((user) => user.name === 'Ada'))

    const hash = await storage.credentials.findHash(answer.user.id)
    assert.match(hash, /^scrypt\$/)
    assert.equal((await storage.tokens.load()).tokens.length, 1)

    const session = await getAs(handle.url, apiPath('/auth/session'), answer.token)
    assert.equal(session.status, 200)
    const sessionBody = await session.json()
    assert.equal(sessionBody.user.id, answer.user.id)
    assert.equal(sessionBody.expiresAt, answer.expiresAt)
    assert.equal('token' in sessionBody, false)
  } finally {
    await handle.close()
    storage.close()
  }
})

test('POST /auth/register validates its body and keeps names unique', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const short = await post(handle.url, apiPath('/auth/register'), {
      name: 'Ada',
      password: 'short',
    })
    await assertRejection(short, 400, /Password must hold 8 to 256/)

    const missing = await post(handle.url, apiPath('/auth/register'), {
      name: 'Ada',
    })
    assert.equal(missing.status, 400)

    const extra = await post(handle.url, apiPath('/auth/register'), {
      name: 'Ada',
      password: 'correct horse',
      email: 'ada@example.com',
    })
    assert.equal(extra.status, 400)

    const notJson = await fetch(`${handle.url}${apiPath('/auth/register')}`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: 'name=Ada',
    })
    assert.equal(notJson.status, 415)

    await createTestUser(handle, 'Grace')
    const taken = await post(handle.url, apiPath('/auth/register'), {
      name: 'grace',
      password: 'correct horse',
    })
    assert.equal(taken.status, 409)
    assert.match((await taken.json()).message, /grace/i)

    const users = await (await fetch(`${handle.url}${apiPath('/users')}`)).json()
    assert.equal(
      users.users.filter((user) => user.name.toLowerCase() === 'grace').length,
      1,
    )
  })
})

test('POST /auth/login answers a token for the right password only', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const account = await registerTestAccount(handle, 'Ada', 'correct horse')

    const right = await post(handle.url, apiPath('/auth/login'), {
      name: 'ada',
      password: 'correct horse',
    })
    assert.equal(right.status, 200)
    const answer = await right.json()
    assert.notEqual(answer.token, account.token)
    assert.equal(answer.user.id, account.user.id)

    const wrong = await post(handle.url, apiPath('/auth/login'), {
      name: 'Ada',
      password: 'correct horsey',
    })
    assert.equal(wrong.status, 401)
    assert.equal(wrong.headers.get('www-authenticate'), 'Bearer')
    assert.deepEqual(await wrong.json(), {
      message: 'Name or password is incorrect.',
    })

    const unknown = await post(handle.url, apiPath('/auth/login'), {
      name: 'Nobody',
      password: 'correct horse',
    })
    assert.equal(unknown.status, 401)
    assert.deepEqual(await unknown.json(), {
      message: 'Name or password is incorrect.',
    })

    const badType = await post(handle.url, apiPath('/auth/login'), {
      name: 7,
      password: true,
    })
    assert.equal(badType.status, 400)

    // Login accepts the stored value as it is, so a short password reaches the
    // check and fails with the one credential message. Only the maximum is a
    // body rule, because it bounds the hash cost.
    const short = await post(handle.url, apiPath('/auth/login'), {
      name: 'Ada',
      password: 'short',
    })
    assert.equal(short.status, 401)

    const tooLong = await post(handle.url, apiPath('/auth/login'), {
      name: 'Ada',
      password: 'x'.repeat(257),
    })
    assert.equal(tooLong.status, 400)
  })
})

test('a user without a credential cannot log in', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    await createTestUser(handle, 'Legacy')
    const created = await post(handle.url, apiPath('/auth/login'), {
      name: 'Legacy',
      password: 'correct horse',
    })
    assert.equal(created.status, 401)

    const users = await (await fetch(`${handle.url}${apiPath('/users')}`)).json()
    const aiUser = users.users.find((user) => user.type === 'ai')
    assert.ok(aiUser)
    const ai = await post(handle.url, apiPath('/auth/login'), {
      name: aiUser.name,
      password: 'correct horse',
    })
    assert.equal(ai.status, 401)
  })
})

test('logout revokes one token and keeps the other', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const account = await registerTestAccount(handle, 'Ada')
    const second = await post(handle.url, apiPath('/auth/login'), {
      name: 'Ada',
      password: 'correct horse',
    })
    const secondToken = (await second.json()).token

    const cleared = await fetch(`${handle.url}${apiPath('/auth/logout')}`, {
      method: 'POST',
      headers: authHeaders(account.token),
    })
    assert.equal(cleared.status, 204)
    assert.equal(await cleared.text(), '')

    const revoked = await getAs(
      handle.url,
      apiPath('/auth/session'),
      account.token,
    )
    assert.equal(revoked.status, 401)
    assert.equal(revoked.headers.get('www-authenticate'), 'Bearer')

    const again = await fetch(`${handle.url}${apiPath('/auth/logout')}`, {
      method: 'POST',
      headers: authHeaders(account.token),
    })
    assert.equal(again.status, 401)

    const alive = await getAs(handle.url, apiPath('/auth/session'), secondToken)
    assert.equal(alive.status, 200)

    const missing = await fetch(`${handle.url}${apiPath('/auth/logout')}`, {
      method: 'POST',
    })
    assert.equal(missing.status, 401)
  })
})

test('an unusable authorization header answers 401', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const account = await registerTestAccount(handle, 'Ada')
    for (const header of [
      'Basic dXNlcjpwYXNz',
      'Bearer',
      `Bearer  ${account.token}`,
      'Bearer ptx_abc',
    ]) {
      const response = await fetch(`${handle.url}${apiPath('/auth/session')}`, {
        headers: { authorization: header },
      })
      assert.equal(response.status, 401, header)
      assert.deepEqual(await response.json(), {
        message: 'Authentication is required.',
      })
    }

    const lower = await fetch(`${handle.url}${apiPath('/auth/session')}`, {
      headers: { authorization: `bearer ${account.token}` },
    })
    assert.equal(lower.status, 200)
  })
})

test('a token expires after its lifetime', async () => {
  const storage = createInMemoryStorage()
  const issuedAt = new Date('2026-12-01T10:00:00.000Z')
  let now = issuedAt
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, demoEngines: [], authClock: () => now },
  })

  try {
    const account = await registerTestAccount(handle, 'Ada')
    assert.equal(account.expiresAt, '2028-11-30T10:00:00.000Z')

    const valid = await getAs(handle.url, apiPath('/auth/session'), account.token)
    assert.equal(valid.status, 200)

    now = new Date(
      issuedAt.getTime() + (AUTH_TOKEN_LIFETIME_DAYS + 1) * 24 * 60 * 60 * 1000,
    )
    const expired = await getAs(
      handle.url,
      apiPath('/auth/session'),
      account.token,
    )
    assert.equal(expired.status, 401)
    assert.equal((await storage.tokens.load()).tokens.length, 0)
  } finally {
    await handle.close()
    storage.close()
  }
})

test('the login throttle refuses the eleventh attempt', async () => {
  const storage = createInMemoryStorage()
  const issuedAt = new Date('2026-12-01T10:00:00.000Z')
  let now = issuedAt
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, demoEngines: [], authClock: () => now },
  })

  try {
    await registerTestAccount(handle, 'Ada')
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const failed = await post(handle.url, apiPath('/auth/login'), {
        name: 'ada',
        password: 'wrong password',
      })
      assert.equal(failed.status, 401, `attempt ${attempt + 1}`)
    }

    const limited = await post(handle.url, apiPath('/auth/login'), {
      name: 'ada',
      password: 'correct horse',
    })
    assert.equal(limited.status, 429)
    assert.deepEqual(await limited.json(), {
      message: 'Too many login attempts. Try again later.',
    })
    assert.ok(Number(limited.headers.get('retry-after')) >= 1)

    const otherName = await registerTestAccount(handle, 'Grace')
    const graceLogin = await post(handle.url, apiPath('/auth/login'), {
      name: 'Grace',
      password: 'correct horse',
    })
    assert.equal(graceLogin.status, 200)
    assert.notEqual(otherName.token, (await graceLogin.json()).token)

    now = new Date(issuedAt.getTime() + 16 * 60 * 1000)
    const afterWindow = await post(handle.url, apiPath('/auth/login'), {
      name: 'Ada',
      password: 'correct horse',
    })
    assert.equal(afterWindow.status, 200)
  } finally {
    await handle.close()
    storage.close()
  }
})

test('an import with an AI token answers 403', async () => {
  const storage = createInMemoryStorage()
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const users = await storage.users.load()
    const aiUser = users.users.find((user) => user.type === 'ai')
    assert.ok(aiUser)

    const token = createAuthToken()
    const issuedAt = new Date('2026-12-01T10:00:00.000Z')
    await storage.tokens.create({
      id: hashAuthToken(token),
      userId: aiUser.id,
      createdAt: issuedAt.toISOString(),
      expiresAt: new Date(
        issuedAt.getTime() + AUTH_TOKEN_LIFETIME_DAYS * 24 * 60 * 60 * 1000,
      ).toISOString(),
    })

    const response = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { openingLevel: 1, pieceIds: [0, 1], pieces: ['H'] },
      token,
    )
    assert.equal(response.status, 403)
    assert.deepEqual(await response.json(), {
      message: 'An AI user cannot import a browser session.',
    })
    assert.equal((await storage.sessions.load()).sessions.length, 0)
  } finally {
    await handle.close()
    storage.close()
  }
})

test('an import without a token writes no row', async () => {
  const storage = createInMemoryStorage()
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const response = await post(handle.url, apiPath('/session-imports'), {
      openingLevel: 1,
      pieceIds: [0, 1],
      pieces: ['H'],
    })
    assert.equal(response.status, 401)
    assert.equal((await storage.sessions.load()).sessions.length, 0)

    const table = HighScoreListSchema.parse(
      (await getJson(handle.url, apiPath('/high-scores?type=human'))).body,
    )
    assert.deepEqual(table.scores, [])
  } finally {
    await handle.close()
    storage.close()
  }
})

// --- Demo runs ---------------------------------------------------------------

/** A stub demo engine that always plans the same log. */
function stubDemoEngine(id, plan) {
  return { id, name: `Engine ${id}`, description: 'stub engine', plan }
}

/** Options for a direct service test: in-memory storage and AI user ids. */
function demoRunOptions(overrides = {}) {
  const storage = overrides.storage ?? createInMemoryStorage()
  return {
    selectPieceId: () => 0,
    seedColumn: 0,
    storage,
    highScores: new HighScoreService(storage.highScores),
    resolveEngineUserId: (engineId) => `ai-${engineId}`,
    ...overrides,
  }
}

/** The statistics one demo game with the same seeds produces. */
function expectedDemoGameStats(plan, selectPieceId = () => 0) {
  const game = createPentixGame({ id: 'expected-game', selectPieceId })
  const session = createDemoSession({
    id: 'expected-session',
    userId: 'demo',
    game,
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn: 0,
  })

  return playDemoSession({
    engine: stubDemoEngine('expected', plan),
    game,
    session,
    selectPieceId,
  }).session.statistics
}

async function getJson(url, path) {
  const response = await fetch(`${url}${path}`)
  return { status: response.status, body: await response.json() }
}

async function waitForDemoRun(url, runId, status = 'completed') {
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const { status: code, body } = await getJson(url, apiPath(`/demo-runs/${runId}`))
    assert.equal(code, 200)
    if (body.status === status) {
      return body
    }
    await new Promise((resolve) => setTimeout(resolve, 5))
  }

  assert.fail(`demo run ${runId} did not reach ${status}`)
}

async function startDemoServer(context = {}) {
  return startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: {
      demoEngines: [
        stubDemoEngine('alpha', () => 'H'),
        stubDemoEngine('beta', () => 'H'),
      ],
      selectPieceId: () => 0,
      demoStartingLevel: DEFAULT_DEMO_STARTING_LEVEL,
      ...context,
    },
  })
}

test('a demo run plays every engine and completes', async () => {
  let ids = 0
  const service = new DemoRunService(
    () => `demo-${ids++}`,
    demoRunOptions({
      engines: [
        stubDemoEngine('alpha', () => 'H'),
        stubDemoEngine('beta', () => 'H'),
      ],
      clock: () => 0,
    }),
  )

  const run = service.startRun(2)
  assert.equal(run.status, 'queued')
  assert.deepEqual(run.engines.map((line) => line.engineId), ['alpha', 'beta'])
  assert.equal(run.gameCount, 2)
  assert.equal(run.completedGameCount, 0)
  assert.deepEqual(run.games, [])

  for (const line of run.engines) {
    assert.equal(line.name, `Engine ${line.engineId}`)
    assert.equal(line.totalPoints, 0)
    assert.equal(line.totalLines, 0)
    assert.equal(line.totalPieces, 0)
    assert.equal(line.playingTimeMs, 0)
    assert.equal(line.playingTimePer1000PiecesMs, null)
  }

  await service.whenIdle()

  const done = service.getRun(run.id)
  assert.equal(done.status, 'completed')
  assert.equal(done.completedGameCount, 2)
  assert.deepEqual(done.games.map((game) => game.index), [0, 1])
  assert.deepEqual(
    done.engines.map((line) => line.engineId),
    ['alpha', 'beta'],
  )
  assert.equal(service.getRun('missing-run'), undefined)
})

test('demo standings sum the games and rank equal engines by id', async () => {
  const expected = expectedDemoGameStats(() => 'H')
  let ids = 0
  let read = 0
  const service = new DemoRunService(
    () => `demo-${ids++}`,
    demoRunOptions({
      engines: [
        stubDemoEngine('beta', () => 'H'),
        stubDemoEngine('alpha', () => 'H'),
      ],
      clock: () => read++,
    }),
  )

  const run = service.startRun(2)
  await service.whenIdle()

  const done = service.getRun(run.id)
  assert.deepEqual(
    done.engines.map((line) => line.engineId),
    ['alpha', 'beta'],
  )

  for (const line of done.engines) {
    assert.equal(line.name, `Engine ${line.engineId}`)
    assert.equal(line.totalPoints, expected.score * 2)
    assert.equal(line.totalLines, expected.clearedLines * 2)
    assert.equal(line.totalPieces, expected.blocks * 2)
    assert.equal(line.playingTimeMs, line.totalPieces)
    assert.equal(line.playingTimePer1000PiecesMs, 1000)
  }

  assert.equal(done.games.length, 2)
  assert.deepEqual(done.games.map((game) => game.index), [0, 1])
  assert.notEqual(done.games[0].id, done.games[1].id)

  for (const game of done.games) {
    assert.deepEqual(
      game.standings.map((row) => row.engineId),
      ['alpha', 'beta'],
    )

    for (const row of game.standings) {
      assert.equal(row.points, expected.score)
      assert.equal(row.lines, expected.clearedLines)
      assert.equal(row.pieces, expected.blocks)
      assert.equal(row.playingTimeMs, row.pieces)
      assert.equal('name' in row, false)
      assert.equal('playingTimePer1000PiecesMs' in row, false)
    }
  }
})

test('each game ranks its own rows while the engine line follows the run totals', async () => {
  const expected = expectedDemoGameStats(() => 'H')
  let ids = 0
  let read = 0
  const service = new DemoRunService(
    () => `demo-${ids++}`,
    demoRunOptions({
      engines: [
        stubDemoEngine('beta', () => 'H'),
        stubDemoEngine('alpha', () => 'H'),
      ],
      clock: () => read++,
    }),
  )

  const run = service.startRun(2)
  await service.whenIdle()

  const done = service.getRun(run.id)
  const rowPoints = done.games.reduce(
    (total, game) => total + game.standings[0].points,
    0,
  )

  for (const game of done.games) {
    assert.deepEqual(
      game.standings.map((row) => row.engineId),
      ['alpha', 'beta'],
    )
    assert.equal(game.standings[0].points, expected.score)
  }

  assert.equal(done.engines[0].totalPoints, rowPoints)
  assert.equal(done.engines[0].totalPoints, done.engines[1].totalPoints)
  assert.deepEqual(
    done.engines.map((line) => line.engineId),
    ['alpha', 'beta'],
  )
})

test('the time per 1000 pieces is null without pieces', () => {
  assert.equal(playingTimePer1000PiecesMs(4.5, 300), 15)
  assert.equal(playingTimePer1000PiecesMs(1, 3), 333.333)
  assert.equal(playingTimePer1000PiecesMs(0, 0), null)
  assert.equal(playingTimePer1000PiecesMs(12, 0), null)
})

test('a throwing planner fails the run without game results', async () => {
  const service = new DemoRunService(
    () => 'demo-1',
    demoRunOptions({
      engines: [
        stubDemoEngine('broken', () => {
          throw new Error('planner exploded')
        }),
      ],
    }),
  )

  const run = service.startRun(1)
  await service.whenIdle()

  const done = service.getRun(run.id)
  assert.equal(done.status, 'failed')
  assert.match(done.error, /planner exploded/)
  assert.deepEqual(done.games, [])

  for (const line of done.engines) {
    assert.equal(line.totalPoints, 0)
    assert.equal(line.totalLines, 0)
    assert.equal(line.totalPieces, 0)
    assert.equal(line.playingTimeMs, 0)
    assert.equal(line.playingTimePer1000PiecesMs, null)
  }
})

test('a demo run rejects a game count outside its bounds', async () => {
  const service = new DemoRunService(
    () => 'demo-1',
    demoRunOptions({ engines: [] }),
  )

  for (const gameCount of [0, -1, 1.5, 257, Number.NaN]) {
    assert.throws(() => service.startRun(gameCount), /1 to 256/)
  }

  const maximum = service.startRun(256)
  assert.equal(maximum.gameCount, 256)
  await service.whenIdle()
  assert.equal(service.getRun(maximum.id).completedGameCount, 256)
})

test('finished runs are retained up to the boundary', async () => {
  let ids = 0
  const service = new DemoRunService(
    () => `demo-${ids++}`,
    demoRunOptions({ engines: [] }),
  )

  const runs = []
  for (let index = 0; index < 33; index += 1) {
    runs.push(service.startRun(1))
  }

  await service.whenIdle()

  assert.equal(service.getRun(runs[0].id), undefined)
  assert.notEqual(service.getRun(runs[32].id), undefined)
})


test('POST /demo-runs starts a background run and reports its standings', async () => {
  await withServerHandle(() => startDemoServer(), async (handle) => {
    const response = await post(handle.url, apiPath('/demo-runs'))
    assert.equal(response.status, 202)

    const run = await response.json()
    assertUuidV7(run.id)
    assert.equal(run.gameCount, 1)
    assert.deepEqual(
      run.engines.map((line) => line.engineId),
      ['alpha', 'beta'],
    )
    assert.deepEqual(run.games, [])
    assert.ok(run.status === 'queued' || run.status === 'running')

    const done = await waitForDemoRun(handle.url, run.id)
    assert.equal(done.status, 'completed')
    assert.equal(done.completedGameCount, 1)
    assert.equal(done.games.length, 1)
    assert.equal(done.games[0].index, 0)
    assertUuidV7(done.games[0].id)
    assert.equal(done.games[0].standings.length, 2)

    for (const line of done.engines) {
      assert.equal(typeof line.engineId, 'string')
      assert.equal(typeof line.name, 'string')
      assert.equal('description' in line, false)
      assert.ok(Number.isInteger(line.totalPoints) && line.totalPoints >= 0)
      assert.ok(Number.isInteger(line.totalLines) && line.totalLines >= 0)
      assert.ok(Number.isInteger(line.totalPieces) && line.totalPieces >= 0)
      assert.ok(typeof line.playingTimeMs === 'number')
      assert.ok(line.playingTimeMs >= 0)
      assert.ok(
        line.playingTimePer1000PiecesMs === null ||
          (typeof line.playingTimePer1000PiecesMs === 'number' &&
            line.playingTimePer1000PiecesMs >= 0),
      )
    }

    for (const row of done.games[0].standings) {
      assert.equal(typeof row.engineId, 'string')
      assert.equal('name' in row, false)
      assert.equal('playingTimePer1000PiecesMs' in row, false)
      assert.ok(Number.isInteger(row.points) && row.points >= 0)
      assert.ok(Number.isInteger(row.lines) && row.lines >= 0)
      assert.ok(Number.isInteger(row.pieces) && row.pieces >= 0)
      assert.ok(typeof row.playingTimeMs === 'number')
    }
  })
})

test('POST /demo-runs accepts the maximum batch', async () => {
  await withServerHandle(() => startDemoServer({ demoEngines: [] }), async (handle) => {
    const response = await post(handle.url, apiPath('/demo-runs'), { gameCount: 256 })
    assert.equal(response.status, 202)

    const run = await response.json()
    assert.equal(run.gameCount, 256)
    assert.deepEqual(run.engines, [])

    const done = await waitForDemoRun(handle.url, run.id)
    assert.equal(done.completedGameCount, 256)
    assert.equal(done.games.length, 256)
    assert.deepEqual(
      done.games.map((game) => game.index),
      Array.from({ length: 256 }, (_, index) => index),
    )
    assert.deepEqual(done.engines, [])
  })
})

test('POST /demo-runs rejects game counts outside its bounds', async () => {
  await withServerHandle(() => startDemoServer(), async (handle) => {
    for (const gameCount of [0, 257, 1.5, '3', null]) {
      const response = await post(handle.url, apiPath('/demo-runs'), { gameCount })
      await assertRejection(response, 400, /1 to 256/)
    }
  })
})

test('GET /demo-runs/{id} rejects unknown and malformed ids', async () => {
  await withServerHandle(() => startDemoServer(), async (handle) => {
    const unknown = await getJson(handle.url, apiPath(`/demo-runs/${UNKNOWN_UUID_V7}`))
    assert.equal(unknown.status, 404)
    assert.match(unknown.body.message, /was not found/)

    const malformed = await getJson(handle.url, apiPath('/demo-runs/not-a-uuid'))
    assert.equal(malformed.status, 400)
    assert.match(malformed.body.message, /UUIDv7/)
  })
})

test('a demo run leaves every human row unchanged', async () => {
  const storage = createInMemoryStorage()
  await withServerHandle(() => startDemoServer({ storage }), async (handle) => {
    const user = await createTestUser(handle)
    const game = await (await post(handle.url, apiPath('/games'), {})).json()
    const sessionResponse = await post(handle.url, apiPath('/game-sessions'), {
      userId: user.id,
      gameId: game.id,
    })
    assert.equal(sessionResponse.status, 201)

    const beforeHumans = (await storage.users.load()).users.filter(
      (entry) => entry.type === 'human',
    )
    const beforeGames = (await storage.games.load()).games
    const beforeSessions = (await storage.sessions.load()).sessions
    const beforeResults = (await storage.sessions.load()).results

    const run = await (
      await post(handle.url, apiPath('/demo-runs'), { gameCount: 1 })
    ).json()
    await waitForDemoRun(handle.url, run.id)

    const afterUsers = (await storage.users.load()).users
    const afterGames = (await storage.games.load()).games
    const afterSessions = (await storage.sessions.load()).sessions
    const afterResults = (await storage.sessions.load()).results

    assert.deepEqual(
      afterUsers.filter((entry) => entry.type === 'human'),
      beforeHumans,
    )
    assert.deepEqual(afterGames.slice(0, beforeGames.length), beforeGames)
    assert.deepEqual(afterSessions, beforeSessions)
    assert.equal(afterGames.length, beforeGames.length + 1)
    assert.equal(afterResults.length, beforeResults.length + 2)
  })
})

test('a demo run stores one game and one result per engine', async () => {
  const storage = createInMemoryStorage()
  await withServerHandle(() => startDemoServer({ storage }), async (handle) => {
    const run = await (
      await post(handle.url, apiPath('/demo-runs'), { gameCount: 2 })
    ).json()
    await waitForDemoRun(handle.url, run.id)

    const games = (await storage.games.load()).games
    const sessions = await storage.sessions.load()
    const aiUserIds = new Set(
      (await storage.users.load()).users
        .filter((entry) => entry.type === 'ai')
        .map((entry) => entry.id),
    )

    assert.equal(games.length, 2)
    assert.equal(sessions.sessions.length, 0)
    assert.equal(sessions.results.length, 4)

    for (const result of sessions.results) {
      assert.equal(games.some((game) => game.id === result.gameId), true)
      assert.equal(aiUserIds.has(result.userId), true)
      assert.equal(result.level, DEFAULT_DEMO_STARTING_LEVEL)
      assert.ok(
        Number.isInteger(result.seedColumn),
        'a stored AI result names its seed column',
      )
      assert.equal(result.status, 'game-over')
      assert.ok(result.statistics.score >= 0)
      assert.equal('actions' in result, false)
      assert.equal('pieces' in result, false)
    }
  })
})
test('a rejected session write fails the run', async () => {
  const storage = createInMemoryStorage()
  const failingStorage = {
    ...storage,
    sessions: {
      ...storage.sessions,
      saveResult: async () => {
        throw new Error('disk full')
      },
    },
  }
  await withServerHandle(() => startDemoServer({ storage: failingStorage }), async (handle) => {
    const run = await (
      await post(handle.url, apiPath('/demo-runs'), { gameCount: 1 })
    ).json()
    const done = await waitForDemoRun(handle.url, run.id, 'failed')

    assert.match(done.error, /disk full/)
    assert.deepEqual(done.games, [])
    for (const line of done.engines) {
      assert.equal(line.totalPoints, 0)
      assert.equal(line.playingTimePer1000PiecesMs, null)
    }
  })
})

test('an in-memory demo run leaves no row after a restart', async () => {
  await withServerHandle(() => startDemoServer(), async (handle) => {
    const run = await (
      await post(handle.url, apiPath('/demo-runs'), { gameCount: 1 })
    ).json()
    await waitForDemoRun(handle.url, run.id)
      })

      const restarted = createInMemoryStorage()
      try {
        assert.deepEqual(await restarted.users.load(), { users: [] })
        assert.deepEqual(await restarted.games.load(), { games: [] })
        assert.deepEqual(await restarted.sessions.load(), { sessions: [], results: [] })
      } finally {
        restarted.close()
      }
})

test('a restarted server reloads stored demo results', async () => {
  const temp = await createTempDataFile()
  const firstStorage = createSqliteStorage({ dataFile: temp.dataFile })
  const first = await startDemoServer({ storage: firstStorage })
  let results = []

  try {
    const run = await (
      await post(first.url, apiPath('/demo-runs'), { gameCount: 1 })
    ).json()
    await waitForDemoRun(first.url, run.id)
    results = (await firstStorage.sessions.load()).results
  } finally {
    await first.close()
    firstStorage.close()
  }

  const secondStorage = createSqliteStorage({ dataFile: temp.dataFile })
  const second = await startDemoServer({ storage: secondStorage })

  try {
    const loaded = await secondStorage.sessions.load()
    assert.deepEqual(loaded.sessions, [])
    assert.deepEqual(loaded.results, results)
    assert.equal(results.length, 2)

    for (const result of results) {
      const game = await secondStorage.games.findById(result.gameId)
      assert.notEqual(game, undefined)
      assert.equal(result.status, 'game-over')
    }

    const aiUsers = (await secondStorage.users.load()).users
    assert.equal(aiUsers.length, 2)
  } finally {
    await second.close()
    secondStorage.close()
  }
})



test('the server seeds one AI user per demo engine', async () => {
  const storage = createInMemoryStorage()
  await withServerHandle(() => startDemoServer({ storage }), async (handle) => {
    const users = (await storage.users.load()).users

    assert.deepEqual(
      users.map((user) => user.engineId),
      ['alpha', 'beta'],
    )
    assert.deepEqual(
      users.map((user) => user.type),
      ['ai', 'ai'],
    )
    assert.deepEqual(
      users.map((user) => user.name),
      ['Engine alpha', 'Engine beta'],
    )
    for (const user of users) {
      assertUuidV7(user.id)
    }

    const fetched = await getJson(handle.url, apiPath(`/users/${users[0].id}`))
    assert.equal(fetched.status, 200)
    assert.equal(fetched.body.type, 'ai')
    assert.equal(fetched.body.engineId, 'alpha')
  })
})

test('POST /users always creates a human user', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const response = await post(handle.url, apiPath('/users'), {
      name: 'Ada',
      type: 'ai',
    })
    assert.equal(response.status, 201)

    const user = await response.json()
    assert.equal(user.type, 'human')
    assert.equal('engineId' in user, false)
  })
})

test('a restarted server reuses the seeded AI users', async () => {
  const temp = await createTempDataFile()
  const firstStorage = createSqliteStorage({ dataFile: temp.dataFile })
  const first = await startDemoServer({ storage: firstStorage })
  let beforeUsers = []

  try {
    beforeUsers = (await firstStorage.users.load()).users
  } finally {
    await first.close()
    firstStorage.close()
  }

  const secondStorage = createSqliteStorage({ dataFile: temp.dataFile })
  const second = await startDemoServer({ storage: secondStorage })

  try {
    assert.equal(beforeUsers.length, 2)
    assert.deepEqual((await secondStorage.users.load()).users, beforeUsers)
  } finally {
    await second.close()
    secondStorage.close()
  }
})

test('a demo run is forgotten after a restart', async () => {
  const first = await startDemoServer()
  let runId

  try {
    const run = await (
      await post(first.url, apiPath('/demo-runs'), { gameCount: 1 })
    ).json()
    runId = run.id
    await waitForDemoRun(first.url, runId)
  } finally {
    await first.close()
  }

  const second = await startTestServer()
  try {
    const { status } = await getJson(second.url, apiPath(`/demo-runs/${runId}`))
    assert.equal(status, 404)
  } finally {
    await second.close()
  }
})


const NON_OPERATION_KEYS = new Set([
  'summary',
  'description',
  'servers',
  'parameters',
  '$ref',
])

async function fetchApiDocument(url) {
  const response = await fetch(`${url}/openapi.json`)
  assert.equal(response.status, 200)
  assert.equal(
    response.headers.get('content-type'),
    'application/json',
  )
  return response.json()
}

function operationEntries(apiDocument) {
  const entries = []
  for (const [path, pathItem] of Object.entries(apiDocument.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (NON_OPERATION_KEYS.has(method)) {
        continue
      }
      entries.push({ method: method.toUpperCase(), path, operation })
    }
  }
  return entries
}

function resolveSchema(apiDocument, schema) {
  const reference = schema?.$ref
  if (reference === undefined) {
    return schema
  }

  return apiDocument.components.schemas[
    reference.replace('#/components/schemas/', '')
  ]
}

test('GET /openapi.json serves the documented API', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const apiDocument = await fetchApiDocument(handle.url)

    assert.equal(apiDocument.openapi, '3.1.0')
    assert.equal(apiDocument.info.title, 'PentixServer API')
    assert.equal(apiDocument.info.version, '1.0.0')
    assert.deepEqual(apiDocument.servers, [
      { url: handle.url, description: 'This server' },
    ])
    assert.equal(Object.keys(apiDocument.paths).length, 19)

    const userSchema = apiDocument.components.schemas.User
    assert.equal(userSchema.properties.isAdmin.type, 'boolean')
    assert.ok(userSchema.required.includes('isAdmin'))
    const createUserSchema = apiDocument.components.schemas.CreateUserRequest
    assert.equal(createUserSchema.properties.isAdmin, undefined)

    for (const path of Object.keys(apiDocument.paths)) {
      assert.ok(
        path.startsWith(`${API_BASE_PATH}/`),
        `documented path ${path} lacks /v1`,
      )
    }
  })
})

test('the document matches the registered routes', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const apiDocument = await fetchApiDocument(handle.url)
    const documented = operationEntries(apiDocument).map(
      ({ method, path }) => `${method} ${path}`,
    )

    assert.deepEqual(documented.sort(), [...listPentixRouteKeys()].sort())
    assert.equal(apiDocument.paths['/docs'], undefined)
    assert.equal(apiDocument.paths['/openapi.json'], undefined)

    for (const { operation } of operationEntries(apiDocument)) {
      assert.equal(typeof operation.summary, 'string')
      assert.ok(Array.isArray(operation.tags))
      assert.ok(operation.tags.length > 0)
    }

    const detailOperation =
      apiDocument.paths[`${API_BASE_PATH}/high-scores/{sessionId}`].get
    assert.deepEqual(detailOperation.tags, ['High scores'])
    const parameters = detailOperation.parameters.map(
      (parameter) => `${parameter.in}:${parameter.name}`,
    )
    assert.ok(parameters.includes('path:sessionId'))
    assert.ok(parameters.includes('query:bestSessionCount'))
    const countParameter = detailOperation.parameters.find(
      (parameter) =>
        parameter.in === 'query' && parameter.name === 'bestSessionCount',
    )
    assert.equal(countParameter.required, false)
    assert.equal(countParameter.schema.default, DEFAULT_BEST_SESSION_COUNT)
    for (const status of ['200', '400', '404']) {
      assert.ok(detailOperation.responses[status])
    }

    const replayOperation =
      apiDocument.paths[`${API_BASE_PATH}/games/{gameId}/replays`].get
    assert.deepEqual(replayOperation.tags, ['Games'])
    const replayParameters = replayOperation.parameters.map(
      (parameter) => `${parameter.in}:${parameter.name}`,
    )
    assert.ok(replayParameters.includes('path:gameId'))
    assert.ok(replayParameters.includes('query:bestSessionCount'))
    for (const status of ['200', '400', '404']) {
      assert.ok(replayOperation.responses[status])
    }

    const listOperation = apiDocument.paths[`${API_BASE_PATH}/high-scores`].get
    assert.deepEqual(listOperation.tags, ['High scores'])

    const gameOperation =
      apiDocument.paths[`${API_BASE_PATH}/high-scores/{sessionId}/game`].get
    assert.deepEqual(gameOperation.tags, ['High scores'])
    const gameParameters = gameOperation.parameters.map(
      (parameter) => `${parameter.in}:${parameter.name}`,
    )
    assert.ok(gameParameters.includes('path:sessionId'))
    assert.ok(gameParameters.includes('query:type'))
    const gameTypeParameter = gameOperation.parameters.find(
      (parameter) => parameter.in === 'query' && parameter.name === 'type',
    )
    assert.equal(gameTypeParameter.required, true)
    assert.deepEqual(gameTypeParameter.schema.enum, ['ai', 'both', 'human'])
    for (const status of ['200', '400', '404']) {
      assert.ok(gameOperation.responses[status])
    }
    const gameBodySchema = resolveSchema(
      apiDocument,
      gameOperation.responses['200'].content['application/json'].schema,
    )
    assert.deepEqual(
      Object.keys(gameBodySchema.properties).sort(),
      ['gameId', 'scores', 'type'],
    )
    assert.equal(
      gameBodySchema.properties.scores.items.$ref,
      '#/components/schemas/HighScoreEntry',
    )

    const entrySchema = resolveSchema(
      apiDocument,
      listOperation.responses['200'].content['application/json'].schema,
    )
    assert.ok(entrySchema.properties.scores)
    const scoreEntry = apiDocument.components.schemas.HighScoreEntry
    assert.equal(scoreEntry.type, 'array')
    assert.equal(scoreEntry.minItems, 5)
    assert.equal(scoreEntry.maxItems, 5)
    assert.equal(scoreEntry.properties, undefined)
    assert.equal(scoreEntry.items.anyOf.length, 5)
    assert.match(
      scoreEntry.description,
      /session id, name, score, achievement date, and user type/,
    )
    for (const schemaName of [
      'HighScoreDetail',
      'HighScoreDetailStatistics',
      'HighScoreSessionSummary',
      'GameHighScoreList',
      'GameReplay',
      'GameReplayGame',
      'GameReplaySession',
    ]) {
      assert.ok(apiDocument.components.schemas[schemaName])
    }

    const settingsPath =
      apiDocument.paths[`${API_BASE_PATH}/users/{id}/settings`]
    assert.deepEqual(settingsPath.get.tags, ['Settings'])
    assert.deepEqual(settingsPath.put.tags, ['Settings'])
    for (const operation of [settingsPath.get, settingsPath.put]) {
      const settingsParameters = operation.parameters.map(
        (parameter) => `${parameter.in}:${parameter.name}`,
      )
      assert.ok(settingsParameters.includes('path:id'))
      assert.ok(settingsParameters.includes('header:authorization'))
      for (const status of ['200', '400', '401', '403']) {
        assert.ok(operation.responses[status])
      }
    }
    assert.ok(settingsPath.put.requestBody)
    const settingsSchema = apiDocument.components.schemas.UserSettings
    assert.deepEqual(Object.keys(settingsSchema.properties).sort(), [
      'game',
      'highScores',
    ])
    assert.deepEqual(
      Object.keys(settingsSchema.properties.game.properties).sort(),
      ['demoEngines', 'rotateDirection', 'showNextPiece', 'startingLevel'],
    )
    assert.deepEqual(
      Object.keys(settingsSchema.properties.highScores.properties),
      ['showAi'],
    )
    const settingsResponseSchema =
      apiDocument.components.schemas.UserSettingsResponse
    assert.deepEqual(
      Object.keys(settingsResponseSchema.properties).sort(),
      ['settings', 'updated'],
    )
    assert.deepEqual(settingsResponseSchema.required.sort(), [
      'settings',
      'updated',
    ])
    assert.equal(
      apiDocument.components.schemas.HighScoreDetail.properties.game,
      undefined,
    )
    assert.equal(
      apiDocument.components.schemas.HighScoreSessionSummary.properties.actions,
      undefined,
    )
    assert.equal(
      apiDocument.components.schemas.HighScoreDetailStatistics.properties
        .pieceCounts,
      undefined,
    )
    assert.ok(
      apiDocument.components.schemas.GameReplayGame.properties.board,
    )
    assert.ok(
      apiDocument.components.schemas.GameReplaySession.properties.actions,
    )

    const gameBody = apiDocument.components.schemas.PentixGame
    assert.deepEqual(Object.keys(gameBody.properties).sort(), [
      'availablePieceIds',
      'cells',
      'height',
      'id',
      'name',
      'pieceIds',
      'width',
    ])
    assert.equal(gameBody.properties.board, undefined)

    const sessionBody = apiDocument.components.schemas.PentixGameSession
    assert.deepEqual(Object.keys(sessionBody.properties).sort(), [
      'activePiece',
      'cells',
      'gameId',
      'height',
      'id',
      'nextPieceIndex',
      'nextPieceKey',
      'statistics',
      'status',
      'userId',
      'width',
    ])
    assert.equal(sessionBody.properties.board, undefined)
  })
})

test('unprefixed and unknown-version paths answer the not-found fallback', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const unprefixed = await post(handle.url, '/users', { name: 'Ada' })
    const unprefixedBody = await unprefixed.json()

    assert.equal(unprefixed.status, 404)
    assert.equal(unprefixedBody.path, '/users')
    assert.match(
      unprefixedBody.message,
      new RegExp(`POST ${API_BASE_PATH}/users`),
    )
    assert.match(unprefixedBody.message, /GET \/docs/)
    assert.match(unprefixedBody.message, /GET \/openapi\.json/)

    const unknownVersion = await fetch(`${handle.url}/v2/users`)
    const unknownVersionBody = await unknownVersion.json()

    assert.equal(unknownVersion.status, 404)
    assert.equal(unknownVersionBody.path, '/v2/users')

    const usersResponse = await fetch(apiUrl(handle.url, '/users'))
    const usersPayload = await usersResponse.json()
    assert.equal(
      usersPayload.users.every((user) => user.type === 'ai'),
      true,
    )
    assert.equal(usersPayload.users.length, demoEngineRegistry.list().length)
  })
})

test('every route config has exactly one handler', () => {
  const storage = createInMemoryStorage()
  const services = {
    lifecycle: new PentixGameLifecycle({ createId: () => UNKNOWN_UUID_V7 }),
    demoRuns: new DemoRunService(
      () => UNKNOWN_UUID_V7,
      demoRunOptions({ engines: [] }),
    ),
    highScores: new HighScoreService(storage.highScores),
  }

  const tableKeys = buildPentixRoutes(services).map(
    ({ route }) => `${route.method.toUpperCase()} ${route.path}`,
  )

  assert.deepEqual(tableKeys, listPentixRouteKeys())
})

test('every route key carries the /v1 prefix', () => {
  const keys = listPentixRouteKeys()
  assert.equal(keys.length, 21)

  for (const key of keys) {
    const path = key.split(' ')[1]
    assert.ok(
      path.startsWith(`${API_BASE_PATH}/`),
      `${key} lacks the /v1 prefix`,
    )
    assert.equal(
      path.slice(API_BASE_PATH.length).startsWith(API_BASE_PATH),
      false,
    )
  }
})

test('the document derives its constraints from the route schemas', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const apiDocument = await fetchApiDocument(handle.url)

    const demoRunBody = resolveSchema(
      apiDocument,
      apiDocument.paths[apiPath('/demo-runs')].post.requestBody.content[
        'application/json'
      ].schema,
    )
    assert.equal(demoRunBody.properties.gameCount.type, 'integer')
    assert.equal(demoRunBody.properties.gameCount.minimum, 1)
    assert.equal(demoRunBody.properties.gameCount.maximum, 256)

    const userIdParameter = apiDocument.paths[apiPath('/users/{id}')].get.parameters.find(
      (parameter) => parameter.name === 'id',
    )
    assert.equal(userIdParameter.in, 'path')
    assert.ok(userIdParameter.schema.pattern.startsWith('^'))
    assert.ok(userIdParameter.schema.pattern.includes('-7[0-9a-f]{3}-'))

    const highScoreTypeParameter = apiDocument.paths[
      apiPath('/high-scores')
    ].get.parameters.find((parameter) => parameter.name === 'type')
    assert.equal(highScoreTypeParameter.in, 'query')
    assert.deepEqual(highScoreTypeParameter.schema.enum, [
      'ai',
      'both',
      'human',
    ])

    const highScoreResponse = resolveSchema(
      apiDocument,
      apiDocument.paths[apiPath('/high-scores')].get.responses['200']
        .content['application/json'].schema,
    )
    assert.deepEqual(highScoreResponse.required.sort(), ['scores', 'type'])

    const scoresSchema = highScoreResponse.properties.scores
    const entrySchema = Array.isArray(scoresSchema.items)
      ? scoresSchema
      : resolveSchema(apiDocument, scoresSchema.items)
    const entryPositions = entrySchema.items.anyOf
    assert.equal(entryPositions.length, 5)
    assert.deepEqual(
      resolveSchema(apiDocument, entryPositions[4]).enum,
      ['human', 'ai'],
    )
  })
})

test('the document documents the session import operation', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const apiDocument = await fetchApiDocument(handle.url)
    const operation = apiDocument.paths[apiPath('/session-imports')].post

    assert.deepEqual(operation.tags, ['Sessions'])
    assert.equal(typeof operation.summary, 'string')

    const requestSchema = resolveSchema(
      apiDocument,
      operation.requestBody.content['application/json'].schema,
    )
    assert.deepEqual(requestSchema.required.sort(), [
      'openingLevel',
      'pieceIds',
      'pieces',
    ])
    assert.equal('name' in requestSchema.properties, false)
    for (const optional of ['gameId', 'engineId', 'seedColumn']) {
      assert.ok(requestSchema.properties[optional])
      assert.equal(requestSchema.required.includes(optional), false)
    }
    assert.ok(
      operation.parameters.some(
        (parameter) =>
          parameter.in === 'header' &&
          parameter.name.toLowerCase() === 'authorization',
      ),
    )

    for (const status of ['200', '201', '400', '401', '403', '404', '409']) {
      assert.ok(operation.responses[status])
    }

    const responseSchema = resolveSchema(
      apiDocument,
      operation.responses['201'].content['application/json'].schema,
    )
    assert.deepEqual(responseSchema.required.sort(), [
      'blocks',
      'clearedLines',
      'score',
      'sessionId',
      'stored',
    ])
    assert.ok(responseSchema.properties.replacedSessionId)
  })
})

test('GET /docs serves a self-contained Swagger UI', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const response = await fetch(`${handle.url}/docs`)
    const html = await response.text()

    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^text\/html/)
    assert.match(html, /<title>PentixServer API<\/title>/)
    assert.ok(html.includes('/openapi.json'))
    assert.ok(html.includes('/docs/swagger-ui-dist/swagger-ui.css'))
    assert.deepEqual(html.match(/https?:\/\/[^"'\s]+/g), null)
  })
})

test('documentation endpoints keep their unversioned paths', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    for (const path of ['/docs', '/openapi.json']) {
      const response = await fetch(`${handle.url}${path}`)
      assert.equal(response.status, 200, `${path} did not answer 200`)
    }
  })
})

test('the Swagger UI assets are served locally', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const stylesheet = await fetch(
      `${handle.url}/docs/swagger-ui-dist/swagger-ui.css`,
    )
    const bundle = await fetch(
      `${handle.url}/docs/swagger-ui-dist/swagger-ui-bundle.js`,
    )

    assert.equal(stylesheet.status, 200)
    assert.match(stylesheet.headers.get('content-type'), /^text\/css/)
    assert.equal(bundle.status, 200)
    assert.match(
      bundle.headers.get('content-type'),
      /^text\/javascript|^application\/javascript/,
    )
    assert.ok((await stylesheet.text()).length > 1000)
    assert.ok((await bundle.text()).length > 1000)
  })
})


test('live responses satisfy the documented schemas', async () => {
  await withServerHandle(() => startDemoServer(), async (handle) => {
    const userResponse = await post(handle.url, apiPath('/users'), { name: 'Ada' })
    assert.equal(userResponse.status, 201)
    const user = UserSchema.parse(await userResponse.json())

    const usersResponse = await fetch(apiUrl(handle.url, '/users'))
    const users = UserListSchema.parse(await usersResponse.json())
    assert.deepEqual(
      users.users.filter((user) => user.type === 'human'),
      [user],
    )

    const gameResponse = await post(handle.url, apiPath('/games'), { name: 'Ranked' })
    assert.equal(gameResponse.status, 201)
    const game = PentixGameSchema.parse(await gameResponse.json())

    const sessionResponse = await post(handle.url, apiPath('/game-sessions'), {
      userId: user.id,
      gameId: game.id,
    })
    assert.equal(sessionResponse.status, 201)
    PentixGameSessionSchema.parse(await sessionResponse.json())

    const runResponse = await post(handle.url, apiPath('/demo-runs'), { gameCount: 1 })
    assert.equal(runResponse.status, 202)
    const queuedRun = DemoRunSnapshotSchema.parse(await runResponse.json())
    assert.equal(queuedRun.status, 'queued')

    const finishedRun = DemoRunSnapshotSchema.parse(
      await waitForDemoRun(handle.url, queuedRun.id),
    )
    assert.equal(finishedRun.engines.length, 2)
    assert.equal(finishedRun.games.length, 1)

    for (const game of finishedRun.games) {
      for (const row of game.standings) {
        DemoRunGameStandingSchema.parse(row)
        assert.equal('name' in row, false)
        assert.equal('playingTimePer1000PiecesMs' in row, false)
      }
    }

    const missing = await getJson(handle.url, apiPath(`/users/${UNKNOWN_UUID_V7}`))
    assert.equal(missing.status, 404)
    ErrorResponseSchema.parse(missing.body)
  })
})

test('a body without a JSON content type is refused', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const response = await fetch(apiUrl(handle.url, '/games'), {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify({ name: 'Plain' }),
    })
    const body = await response.json()

    assert.equal(response.status, 415)
    ErrorResponseSchema.parse(body)

    const afterResponse = await post(handle.url, apiPath('/games'))
    assert.equal(afterResponse.status, 201)
    assert.equal((await afterResponse.json()).name, '')
  })
})

test('malformed JSON keeps its 400 answer', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const response = await post(handle.url, apiPath('/games'), '{invalid-json')
    const body = await response.json()

    assert.equal(response.status, 400)
    ErrorResponseSchema.parse(body)
  })
})

test('the shipped app settings name the data file and the backup directory', async () => {
  const raw = JSON.parse(await readFile(DEFAULT_SETTINGS_FILE, 'utf8'))
  const settings = loadPentixServerSettings({ env: {} })

  assert.deepEqual(Object.keys(raw).sort(), [
    'backupDirectory',
    'dataFile',
    'logDirectory',
  ])
  assert.equal(raw.dataFile, 'C:\\db\\pentix\\pentix.db')
  assert.equal(raw.backupDirectory, 'C:\\db\\Backups\\pentix')
  assert.equal(raw.logDirectory, '../../logs')
  assert.equal(settings.settingsFile, path.resolve(DEFAULT_SETTINGS_FILE))
  assert.ok(path.isAbsolute(settings.dataFile))
  assert.ok(path.isAbsolute(settings.backupDirectory))
  assert.equal(path.basename(settings.dataFile), 'pentix.db')

  if (process.platform === 'win32') {
    assert.equal(settings.dataFile, 'C:\\db\\pentix\\pentix.db')
    assert.equal(settings.backupDirectory, 'C:\\db\\Backups\\pentix')
  }
})

test('a relative settings path resolves against the settings folder', async () => {
  const temp = await createTempDataFile()

  try {
    const settingsFile = path.join(temp.directory, 'settings.json')
    await writeFile(
      settingsFile,
      JSON.stringify({ dataFile: 'data/pentix.db', backupDirectory: 'backups' }),
    )

    const settings = loadPentixServerSettings({ settingsFile, env: {} })

    assert.equal(settings.dataFile, path.join(temp.directory, 'data', 'pentix.db'))
    assert.equal(settings.backupDirectory, path.join(temp.directory, 'backups'))
  } finally {
  }
})

test('the environment overrides the settings file values', async () => {
  const temp = await createTempDataFile()

  try {
    const settingsFile = path.join(temp.directory, 'settings.json')
    await writeFile(
      settingsFile,
      JSON.stringify({ dataFile: 'pentix.db', backupDirectory: 'backups' }),
    )
    const overrideDataFile = path.join(temp.directory, 'other', 'pentix.db')
    const overrideBackupDirectory = path.join(temp.directory, 'other-backups')

    const fromFile = loadPentixServerSettings({ settingsFile, env: {} })
    assert.equal(fromFile.dataFile, path.join(temp.directory, 'pentix.db'))

    const overridden = loadPentixServerSettings({
      env: {
        PENTIX_SERVER_SETTINGS_FILE: settingsFile,
        PENTIX_DATA_FILE: overrideDataFile,
        PENTIX_BACKUP_DIRECTORY: overrideBackupDirectory,
      },
    })

    assert.equal(overridden.settingsFile, settingsFile)
    assert.equal(overridden.dataFile, overrideDataFile)
    assert.equal(overridden.backupDirectory, overrideBackupDirectory)
  } finally {
  }
})

test('a broken settings file throws a named SettingsError', async () => {
  const temp = await createTempDataFile()

  try {
    const missingFile = path.join(temp.directory, 'absent.json')
    assert.throws(
      () => loadPentixServerSettings({ settingsFile: missingFile, env: {} }),
      (error) =>
        error instanceof SettingsError && error.message.includes(missingFile),
    )

    const malformed = path.join(temp.directory, 'malformed.json')
    await writeFile(malformed, '{not json')
    assert.throws(
      () => loadPentixServerSettings({ settingsFile: malformed, env: {} }),
      /is not valid JSON/,
    )

    const unknownKey = path.join(temp.directory, 'unknown.json')
    await writeFile(
      unknownKey,
      JSON.stringify({ dataFile: 'a.db', backupDirectory: 'b', extra: 'x' }),
    )
    assert.throws(
      () => loadPentixServerSettings({ settingsFile: unknownKey, env: {} }),
      /extra/,
    )

    const emptyValue = path.join(temp.directory, 'empty.json')
    await writeFile(
      emptyValue,
      JSON.stringify({ dataFile: 'a.db', backupDirectory: '  ' }),
    )
    assert.throws(
      () => loadPentixServerSettings({ settingsFile: emptyValue, env: {} }),
      /backupDirectory/,
    )

    const missingKey = path.join(temp.directory, 'missing-key.json')
    await writeFile(missingKey, JSON.stringify({ dataFile: 'a.db' }))
    assert.throws(
      () => loadPentixServerSettings({ settingsFile: missingKey, env: {} }),
      /backupDirectory/,
    )
  } finally {
  }
})

test('the backup stamp carries the UTC minute', () => {
  assert.equal(
    formatBackupStamp(new Date(Date.UTC(2026, 10, 28, 15, 30))),
    '202611281530',
  )
  assert.equal(
    formatBackupStamp(new Date(Date.UTC(2026, 0, 5, 4, 7))),
    '202601050407',
  )
})

test('a daylight-saving change does not repeat a backup name', () => {
  // Both instants read 02:30 on the local clock of Europe/Berlin, one before
  // the fall-back and one after it. The UTC minute keeps them apart.
  const beforeFallBack = new Date(Date.UTC(2026, 9, 25, 0, 30))
  const afterFallBack = new Date(Date.UTC(2026, 9, 25, 1, 30))

  assert.equal(formatBackupStamp(beforeFallBack), '202610250030')
  assert.equal(formatBackupStamp(afterFallBack), '202610250130')
  assert.notEqual(
    formatBackupStamp(beforeFallBack),
    formatBackupStamp(afterFallBack),
  )
})

/**
 * Reads the backup stamp and the UTC date of one instant in a child process
 * whose machine zone is `timeZone`. The parent process reads its zone once, so
 * a child with its own environment is the only portable way.
 */
async function readStampInZone(timeZone) {
  const backupModule = new URL(
    '../apps/pentix-server/dist/storage/backup.js',
    import.meta.url,
  ).href
  const coreModule = import.meta.resolve('#pentix/core')
  const script = `
    import { formatBackupStamp } from ${JSON.stringify(backupModule)}
    import { utcDateFromInstant } from ${JSON.stringify(coreModule)}
    const instant = new Date(1795946400000)
    console.log(JSON.stringify({
      stamp: formatBackupStamp(instant),
      date: utcDateFromInstant(instant),
    }))
  `
  const { stdout } = await promisify(execFile)(
    process.execPath,
    ['--input-type=module', '--eval', script],
    { env: { ...process.env, TZ: timeZone } },
  )

  return JSON.parse(stdout.trim())
}

test('the datetime helpers ignore the machine zone', async () => {
  for (const timeZone of [
    'Pacific/Kiritimati',
    'America/New_York',
    'Europe/Saratov',
  ]) {
    assert.deepEqual(await readStampInZone(timeZone), {
      stamp: '202611291000',
      date: '2026-11-29T10:00:00.000Z',
    })
  }
})

test('a storage backup copies the retained rows', async () => {
  const temp = await createTempDataFile()
  const backupDirectory = path.join(temp.directory, 'backups')
  const game = createPentixGame({
    id: uuidv7(),
    name: 'Backed up',
    selectPieceId: () => 3,
  })
  const user = createUser({ id: uuidv7(), name: 'Ada' })
  const log = {
    sessionId: uuidv7(),
    userId: user.id,
    gameId: game.id,
    pieces: [{ pieceId: 3, actions: 'RC' }],
  }
  const storage = createSqliteStorage({ dataFile: temp.dataFile })

  try {
    await storage.users.create(user)
    await storage.games.create(game)
    await storage.sessions.create(log)
  } finally {
    storage.close()
  }

  const now = new Date(Date.UTC(2026, 10, 28, 15, 30))
  const result = await createStorageBackup({
    dataFile: temp.dataFile,
    backupDirectory,
    now,
  })

  try {
    assert.equal(
      result.backupFile,
      path.join(backupDirectory, '202611281530-pentix.db'),
    )
    assert.ok(existsSync(result.backupFile))

    const copy = createSqliteStorage({ dataFile: result.backupFile })

    try {
      assert.deepEqual(await copy.users.load(), { users: [user] })
      assert.deepEqual(await copy.games.load(), { games: [game] })
      assert.deepEqual(await copy.sessions.load(), {
        sessions: [log],
        results: [],
      })
    } finally {
      copy.close()
    }
  } finally {
  }
})

test('a backup creates a missing backup directory', async () => {
  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  storage.close()

  const backupDirectory = path.join(temp.directory, 'nested', 'backups')

  try {
    const { backupFile } = await createStorageBackup({
      dataFile: temp.dataFile,
      backupDirectory,
      now: new Date(Date.UTC(2026, 10, 28, 15, 30)),
    })

    assert.equal(path.dirname(backupFile), backupDirectory)
    assert.ok(existsSync(backupFile))
  } finally {
  }
})

test('a backup without a data file fails and writes nothing', async () => {
  const temp = await createTempDataFile()
  const backupDirectory = path.join(temp.directory, 'backups')
  const dataFile = path.join(temp.directory, 'absent.db')

  try {
    await assert.rejects(
      createStorageBackup({ dataFile, backupDirectory }),
      (error) =>
        error instanceof StorageError && error.message.includes(dataFile),
    )
    assert.equal(existsSync(backupDirectory), false)
  } finally {
  }
})

test('a second backup in the same minute is refused', async () => {
  const temp = await createTempDataFile()
  const backupDirectory = path.join(temp.directory, 'backups')
  const user = createUser({ id: uuidv7(), name: 'Ada' })
  const storage = createSqliteStorage({ dataFile: temp.dataFile })

  try {
    await storage.users.create(user)
  } finally {
    storage.close()
  }

  const now = new Date(Date.UTC(2026, 10, 28, 15, 30))
  const first = await createStorageBackup({
    dataFile: temp.dataFile,
    backupDirectory,
    now,
  })
  const bytesBefore = await readFile(first.backupFile)

  try {
    await assert.rejects(
      createStorageBackup({ dataFile: temp.dataFile, backupDirectory, now }),
      (error) =>
        error instanceof StorageError &&
        error.message.includes(first.backupFile),
    )
    assert.deepEqual(await readFile(first.backupFile), bytesBefore)

    const copy = createSqliteStorage({ dataFile: first.backupFile })

    try {
      assert.deepEqual(await copy.users.load(), { users: [user] })
    } finally {
      copy.close()
    }
  } finally {
  }
})

test('a backup reads a live write-ahead-logging store', async () => {
  const temp = await createTempDataFile()
  const backupDirectory = path.join(temp.directory, 'backups')
  const user = createUser({ id: uuidv7(), name: 'WAL user' })
  const storage = createSqliteStorage({ dataFile: temp.dataFile })

  try {
    await storage.users.create(user)
    assert.equal(storage.pragmas().journalMode, 'wal')

    const { backupFile } = await createStorageBackup({
      dataFile: temp.dataFile,
      backupDirectory,
      now: new Date(Date.UTC(2026, 10, 28, 15, 30)),
    })
    const copy = createSqliteStorage({ dataFile: backupFile })

    try {
      assert.deepEqual(await copy.users.load(), { users: [user] })
    } finally {
      copy.close()
    }
  } finally {
    storage.close()
  }
})


// --- High scores -------------------------------------------------------------

const FIXED_HIGH_SCORE_DATE = '2026-11-28T10:15:00.000Z'

/** Returns the fixed achievement instant as a fresh date value. */
function fixedHighScoreDate() {
  return new Date(FIXED_HIGH_SCORE_DATE)
}

/** One high-score row for a storage or service test. */
function highScoreEntry(overrides = {}) {
  return {
    sessionId: uuidv7(),
    userId: uuidv7(),
    name: 'Ada',
    type: 'human',
    score: 100,
    achievedAt: FIXED_HIGH_SCORE_DATE,
    ...overrides,
  }
}

/** The session fields that the high-score backfill reads. */
function highScoreSession(id, userId, score, status = 'game-over') {
  return { id, userId, status, statistics: { score } }
}

test('SQLite high scores round-trip in table order', async () => {
  const temp = await createTempDataFile()
  const entries = [
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-000000000001',
      name: 'Bot',
      type: 'ai',
      score: 30,
      achievedAt: '2026-11-28T10:00:00.000Z',
    }),
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-000000000002',
      name: 'Bot',
      type: 'ai',
      score: 30,
      achievedAt: '2026-11-28T09:00:00.000Z',
    }),
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-000000000003',
      name: 'Bot',
      type: 'ai',
      score: 10,
    }),
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-000000000004',
      score: 50,
    }),
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-000000000005',
      score: 5,
    }),
  ]

  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    for (const entry of entries) {
      await storage.highScores.submit(entry, HIGH_SCORE_TABLE_SIZE)
    }
  } finally {
    storage.close()
  }

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    const loaded = await reopened.highScores.load()
    assert.deepEqual(
      loaded.entries.map((entry) => entry.sessionId),
      [
        '018f0000-0000-7000-8000-000000000002',
        '018f0000-0000-7000-8000-000000000001',
        '018f0000-0000-7000-8000-000000000003',
        '018f0000-0000-7000-8000-000000000004',
        '018f0000-0000-7000-8000-000000000005',
      ],
    )
  } finally {
    reopened.close()
  }
})

test('the SQLite store rejects a stored date outside the UTC form', async () => {
  const storedDates = [
    '2026-11-28T10:15:00',
    '2026-11-28T14:15:00.000+04:00',
    '2026-11-28 10:15:00.000Z',
  ]

  for (const storedDate of storedDates) {
    const temp = await createTempDataFile()
    const entry = highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-0000000000aa',
    })

    const storage = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      await storage.highScores.submit(entry, HIGH_SCORE_TABLE_SIZE)
    } finally {
      storage.close()
    }

    const raw = new DatabaseSync(temp.dataFile)
    raw.prepare('UPDATE high_scores SET achieved_at = ?').run(storedDate)
    raw.close()

    const reopened = createSqliteStorage({ dataFile: temp.dataFile })
    try {
      await assert.rejects(
        reopened.highScores.load(),
        (error) =>
          error instanceof StorageError &&
          error.message.includes(entry.sessionId),
        storedDate,
      )
    } finally {
      reopened.close()
    }
  }
})

test('high-score rows order by instant across a date boundary', () => {
  const earlier = highScoreEntry({
    score: 100,
    achievedAt: '2026-11-29T23:30:00.000Z',
  })
  const later = highScoreEntry({
    score: 100,
    achievedAt: '2026-11-30T00:30:00.000Z',
  })

  assert.equal(compareHighScoreEntries(earlier, later), -1)
  assert.equal(compareHighScoreEntries(later, earlier), 1)
  assert.deepEqual(
    orderHighScoreEntries([later, earlier], 2).map((entry) => entry.sessionId),
    [earlier.sessionId, later.sessionId],
  )
})

test('a compact entry carries the millisecond count of its date', () => {
  const view = {
    sessionId: '018f0000-0000-7000-8000-0000000000bb',
    name: 'Ada',
    score: 1200,
    achievedAt: FIXED_HIGH_SCORE_DATE,
    type: 'human',
  }
  const entry = toCompactHighScore(view)

  assert.equal(entry.length, 5)
  assert.equal(decodeTimestamp(entry[3]), Date.parse(FIXED_HIGH_SCORE_DATE))
  assert.equal(entry[4], 'human')
  assert.throws(
    () => toCompactHighScore({ ...view, achievedAt: '2026-11-28T10:15:00' }),
    /outside the UTC date form/,
  )
})

test('a date outside the UTC form fails the published schema', () => {
  const body = {
    sessionId: uuidv7(),
    userId: uuidv7(),
    name: 'Ada',
    type: 'human',
    score: 100,
    clearedLines: 1,
    blocks: 2,
    achievedAt: FIXED_HIGH_SCORE_DATE,
  }

  assert.equal(HighScoreSessionSummarySchema.safeParse(body).success, true)
  for (const achievedAt of [
    '2026-11-28T10:15:00',
    '2026-11-28T14:15:00.000+04:00',
  ]) {
    assert.equal(
      HighScoreSessionSummarySchema.safeParse({ ...body, achievedAt }).success,
      false,
      achievedAt,
    )
  }
})

test('the high-score store keeps the table limit per type', async () => {
  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })

  try {
    for (let score = 0; score < 5; score += 1) {
      await storage.highScores.submit(
        highScoreEntry({
          sessionId: `018f0000-0000-7000-8000-00000000000${score}`,
          score,
        }),
        3,
      )
    }

    const loaded = await storage.highScores.load()
    assert.deepEqual(
      loaded.entries.map((entry) => entry.score),
      [4, 3, 2],
    )

    await storage.highScores.replace(
      [highScoreEntry({ sessionId: '018f0000-0000-7000-8000-000000000010', score: 7 })],
      1,
    )
    assert.deepEqual(
      (await storage.highScores.load()).entries.map((entry) => entry.score),
      [7],
    )
  } finally {
    storage.close()
  }
})

test('in-memory high scores keep the limit and update one session', async () => {
  const storage = createInMemoryStorage()

  try {
    for (let score = 0; score < HIGH_SCORE_TABLE_SIZE + 5; score += 1) {
      await storage.highScores.submit(
        highScoreEntry({
          sessionId: `018f0000-0000-7000-8000-${String(score).padStart(12, '0')}`,
          score,
        }),
        HIGH_SCORE_TABLE_SIZE,
      )
    }

    let entries = (await storage.highScores.load()).entries
    assert.equal(entries.length, HIGH_SCORE_TABLE_SIZE)
    assert.equal(entries[0].score, HIGH_SCORE_TABLE_SIZE + 4)
    assert.equal(entries.at(-1).score, 5)

    const updated = highScoreEntry({
      sessionId: entries.at(-1).sessionId,
      name: 'Grace',
      score: 5000,
    })
    await storage.highScores.submit(updated, HIGH_SCORE_TABLE_SIZE)
    entries = (await storage.highScores.load()).entries
    assert.equal(entries[0].sessionId, updated.sessionId)
    assert.equal(
      entries.filter((entry) => entry.sessionId === updated.sessionId).length,
      1,
    )
  } finally {
    storage.close()
  }
})


test('the UUIDv7 helper reads a date and rejects other ids', () => {
  const id = '018cc251-f400-7000-8000-000000000000'
  assert.equal(
    achievedAtFromSessionId(id),
    new Date(Number.parseInt('018cc251f400', 16)).toISOString(),
  )
  assert.equal(achievedAtFromSessionId('session-demo'), undefined)
  assert.equal(
    achievedAtFromSessionId('018f0f3a-4a3f-4000-8000-000000000000'),
    undefined,
  )
})

test('the high-score service loads once and answers reads from memory', async () => {
  const storage = createInMemoryStorage()
  const stored = highScoreEntry({ name: 'Ada', score: 900 })
  await storage.highScores.submit(stored, HIGH_SCORE_TABLE_SIZE)

  let calls = 0
  const repository = {
    async load() {
      calls += 1
      return storage.highScores.load()
    },
    async submit(entry, tableLimit) {
      calls += 1
      return storage.highScores.submit(entry, tableLimit)
    },
    async replace(entries, tableLimit) {
      calls += 1
      return storage.highScores.replace(entries, tableLimit)
    },
  }
  const service = new HighScoreService(
    repository,
    () => fixedHighScoreDate(),
  )

  try {
    await service.load()
    assert.equal(calls, 1)
    assert.deepEqual(service.list('human'), [
      {
        sessionId: stored.sessionId,
        name: 'Ada',
        score: 900,
        achievedAt: FIXED_HIGH_SCORE_DATE,
        type: 'human',
      },
    ])

    calls = 0
    service.list('human')
    service.list('ai')
    assert.equal(calls, 0)

    const submittedSessionId = uuidv7()
    await service.submit({
      sessionId: submittedSessionId,
      userId: stored.userId,
      name: 'Grace',
      type: 'human',
      score: 1000,
    })
    assert.equal(calls, 1)
    assert.deepEqual(service.list('human')[0], {
      sessionId: submittedSessionId,
      name: 'Grace',
      score: 1000,
      achievedAt: FIXED_HIGH_SCORE_DATE,
      type: 'human',
    })
    assert.deepEqual(service.find(submittedSessionId), {
      sessionId: submittedSessionId,
      name: 'Grace',
      score: 1000,
      achievedAt: FIXED_HIGH_SCORE_DATE,
      type: 'human',
    })
    assert.equal(service.find(uuidv7()), undefined)
  } finally {
    storage.close()
  }
})

test('a failed submission leaves the memory tables unchanged', async () => {
  const repository = {
    async load() {
      return { entries: [] }
    },
    async submit() {
      throw new Error('high score write failed')
    },
    async replace() {},
  }
  const service = new HighScoreService(repository)
  await service.load()

  await assert.rejects(
    service.submit({
      sessionId: uuidv7(),
      userId: uuidv7(),
      name: 'Ada',
      type: 'human',
      score: 500,
    }),
    /high score write failed/,
  )
  assert.deepEqual(service.list('human'), [])
  assert.deepEqual(service.list('ai'), [])
})

test('an empty high-score table is rebuilt from finished sessions', async () => {
  const storage = createInMemoryStorage()
  const human = createUser({ id: uuidv7(), name: 'Ada' })
  const bot = createUser({
    id: uuidv7(),
    name: 'Delphi 5',
    type: 'ai',
    engineId: 'delphi5',
  })
  const humanSession = highScoreSession(uuidv7(), human.id, 120)
  const botSession = highScoreSession(uuidv7(), bot.id, 80)
  const users = new Map([
    [human.id, human],
    [bot.id, bot],
  ])

  const service = new HighScoreService(storage.highScores)
  try {
    await service.load()
    await service.backfill(
      [humanSession, botSession],
      (userId) => users.get(userId),
    )

    const entries = (await storage.highScores.load()).entries
    assert.equal(entries.length, 2)

    const humanEntry = entries.find((entry) => entry.type === 'human')
    assert.equal(humanEntry.name, 'Ada')
    assert.equal(humanEntry.score, 120)
    assert.equal(
      humanEntry.achievedAt,
      achievedAtFromSessionId(humanSession.id),
    )

    const aiEntry = entries.find((entry) => entry.type === 'ai')
    assert.equal(aiEntry.name, 'Delphi 5')
    assert.equal(aiEntry.score, 80)
  } finally {
    storage.close()
  }
})

test('the backfill skips an active session and an id without a UUIDv7 date', async () => {
  const storage = createInMemoryStorage()
  const user = createUser({ id: uuidv7(), name: 'Ada' })
  const service = new HighScoreService(storage.highScores)

  try {
    await service.load()
    await service.backfill(
      [
        highScoreSession(uuidv7(), user.id, 10, 'active'),
        highScoreSession('session-demo', user.id, 20),
      ],
      () => user,
    )

    assert.deepEqual(await storage.highScores.load(), { entries: [] })
  } finally {
    storage.close()
  }
})

test('a non-empty high-score table is not rewritten at startup', async () => {
  const storage = createInMemoryStorage()
  const user = createUser({ id: uuidv7(), name: 'Ada' })
  await storage.highScores.submit(
    highScoreEntry({ name: 'Grace', score: 5 }),
    HIGH_SCORE_TABLE_SIZE,
  )

  let replaceCalls = 0
  const repository = {
    async load() {
      return storage.highScores.load()
    },
    async submit(entry, tableLimit) {
      return storage.highScores.submit(entry, tableLimit)
    },
    async replace(entries, tableLimit) {
      replaceCalls += 1
      return storage.highScores.replace(entries, tableLimit)
    },
  }

  const service = new HighScoreService(repository)
  try {
    await service.load()
    await service.backfill(
      [highScoreSession(uuidv7(), user.id, 999)],
      () => user,
    )

    assert.equal(replaceCalls, 0)
    assert.equal((await storage.highScores.load()).entries.length, 1)
  } finally {
    storage.close()
  }
})


/**
 * Plays one local 1Line session to game-over and answers a valid import body.
 * The server records no HTTP action log, so a finished human log comes from the
 * same local play that the browser records.
 */
function buildFinishedImportBody() {
  let game = createPentixGame({ id: uuidv7(), selectPieceId: () => 0 })
  let session = createPentixGameSession({
    id: uuidv7(),
    userId: uuidv7(),
    game,
  })
  const entries = []

  const record = (code) => {
    const pieceId = getPieceDefinition(session.activePiece.key).id
    const last = entries.at(-1)
    if (last === undefined || entries.length <= session.nextPieceIndex - 1) {
      entries.push({ pieceId, actions: code })
    } else {
      last.actions += code
    }
  }

  for (let step = 0; step < 400 && session.status !== 'game-over'; step += 1) {
    record('H')
    const dropped = gameSessionEngine.drop(session, game, () => 0)
    game = dropped.game
    session = dropped.session

    record('T')
    const ticked = gameSessionEngine.tick(session, game, () => 0)
    game = ticked.game
    session = ticked.session
  }

  assert.equal(session.status, 'game-over')
  return {
    openingLevel: 1,
    pieceIds: [...game.pieceIds],
    pieces: entries.map((entry) => entry.actions),
  }
}

test('a finished human session enters the human high-score table', async () => {
  const clock = fixedHighScoreDate()
  const storage = createInMemoryStorage()
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: {
      storage,
      selectPieceId: () => 0,
      highScoreClock: () => clock,
    },
  })

  try {
    const account = await registerTestAccount(handle, 'Ada')
    const response = await postAs(
      handle.url,
      apiPath('/session-imports'),
      buildFinishedImportBody(),
      account.token,
    )
    assert.equal(response.status, 201)
    const finished = SessionImportSchema.parse(await response.json())

    const { status, body } = await getJson(
      handle.url,
      apiPath('/high-scores?type=human'),
    )
    assert.equal(status, 200)
    assert.equal(body.type, 'human')

    const parsed = HighScoreListSchema.parse(body)
    assert.deepEqual(parsed.scores, [
      [
        finished.sessionId,
        'Ada',
        finished.score,
        encodeTimestamp(Date.parse(clock.toISOString())),
        'human',
      ],
    ])

    const detail = HighScoreDetailSchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/high-scores/${finished.sessionId}`),
        )
      ).body,
    )
    assert.equal('pieceCounts' in detail.statistics, false)
    assert.equal(detail.bestSessions.length, 1)
    const human = detail.bestSessions[0]
    assert.equal(human.sessionId, finished.sessionId)
    assert.equal(human.type, 'human')
    assert.equal('level' in human, false)
    assert.equal('seedColumn' in human, false)
    assert.equal('engineId' in human, false)
    assert.equal('actions' in human, false)

    const replay = GameReplaySchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/games/${detail.gameId}/replays`),
        )
      ).body,
    )
    assert.equal(replay.bestSessions.length, 1)
    const humanReplay = replay.bestSessions[0]
    assert.equal(humanReplay.type, 'human')
    assert.equal(humanReplay.level, 1)
    assert.equal('seedColumn' in humanReplay, false)
    const storedLog = (await storage.sessions.load()).sessions.find(
      (log) => log.sessionId === finished.sessionId,
    )
    assert.ok(storedLog)
    assert.deepEqual(
      humanReplay.actions,
      storedLog.pieces.map((piece) => piece.actions),
    )
    assert.equal(humanReplay.actions.join('').includes('T'), true)
  } finally {
    await handle.close()
    storage.close()
  }
})

test('an unfinished human session stays out of the high-score table', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const user = await createTestUser(handle, 'Ada')
    const session = await (
      await post(handle.url, apiPath('/game-sessions'), { userId: user.id })
    ).json()

    const { status, body } = await getJson(
      handle.url,
      apiPath('/high-scores?type=human'),
    )
    assert.equal(status, 200)
    assert.deepEqual(body, { type: 'human', scores: [] })
  })
})

test('GET /v1/high-scores rejects a missing or bad type filter', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    for (const requestPath of [
      '/high-scores',
      '/high-scores?type=bot',
      '/high-scores?type=ai&type=human',
    ]) {
      const response = await fetch(apiUrl(handle.url, requestPath))
      assert.equal(response.status, 400)
      assert.match(
        response.headers.get('content-type') ?? '',
        /application\/json/,
      )
      assert.deepEqual(await response.json(), {
        message: 'High score type must be one of: ai, both, human.',
      })
    }

    for (const type of ['ai', 'both', 'human']) {
      const response = await fetch(
        apiUrl(handle.url, `/high-scores?type=${type}`),
      )
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), { type, scores: [] })
    }
  })
})

test('a both read ranks the two tables in one list', async () => {
  const storage = createInMemoryStorage()
  const rows = [
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-0000000000c1',
      name: 'Ada',
      score: 1200,
      achievedAt: '2026-11-28T10:00:00.000Z',
    }),
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-0000000000c2',
      name: 'Grace',
      score: 800,
      achievedAt: '2026-11-28T10:05:00.000Z',
    }),
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-0000000000c3',
      name: 'Delphi 5',
      type: 'ai',
      score: 1100,
      achievedAt: '2026-11-28T10:02:00.000Z',
    }),
  ]
  for (const row of rows) {
    await storage.highScores.submit(row, HIGH_SCORE_TABLE_SIZE)
  }

  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const { status, body } = await getJson(
      handle.url,
      apiPath('/high-scores?type=both'),
    )
    assert.equal(status, 200)
    assert.equal(body.type, 'both')

    const parsed = HighScoreListSchema.parse(body)
    assert.deepEqual(
      parsed.scores.map((entry) => entry[2]),
      [1200, 1100, 800],
    )
    assert.deepEqual(
      parsed.scores.map((entry) => entry[4]),
      ['human', 'ai', 'human'],
    )

    const humanOnly = HighScoreListSchema.parse(
      (await getJson(handle.url, apiPath('/high-scores?type=human'))).body,
    )
    assert.deepEqual(
      humanOnly.scores.map((entry) => entry[1]),
      ['Ada', 'Grace'],
    )
  } finally {
    await handle.close()
    storage.close()
  }
})

test('a both read orders a tie by date and then session id', async () => {
  const storage = createInMemoryStorage()
  const rows = [
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-0000000000d3',
      name: 'Ada',
      score: 900,
      achievedAt: '2026-11-28T10:00:00.000Z',
    }),
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-0000000000d1',
      name: 'Delphi 5',
      type: 'ai',
      score: 900,
      achievedAt: '2026-11-28T09:00:00.000Z',
    }),
    highScoreEntry({
      sessionId: '018f0000-0000-7000-8000-0000000000d2',
      name: 'Random',
      type: 'ai',
      score: 900,
      achievedAt: '2026-11-28T10:00:00.000Z',
    }),
  ]
  for (const row of rows) {
    await storage.highScores.submit(row, HIGH_SCORE_TABLE_SIZE)
  }

  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const parsed = HighScoreListSchema.parse(
      (await getJson(handle.url, apiPath('/high-scores?type=both'))).body,
    )
    assert.deepEqual(
      parsed.scores.map((entry) => entry[0]),
      [
        '018f0000-0000-7000-8000-0000000000d1',
        '018f0000-0000-7000-8000-0000000000d2',
        '018f0000-0000-7000-8000-0000000000d3',
      ],
    )
  } finally {
    await handle.close()
    storage.close()
  }
})

test('an imported finished session enters the human table', async () => {
  const storage = createInMemoryStorage()
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const account = await registerTestAccount(handle, 'Ada')
    const body = buildFinishedImportBody()

    const response = await postAs(
      handle.url,
      apiPath('/session-imports'),
      body,
      account.token,
    )
    assert.equal(response.status, 201)
    const imported = SessionImportSchema.parse(await response.json())
    assertUuidV7(imported.sessionId)
    assert.ok(imported.score > 0)

    const table = HighScoreListSchema.parse(
      (await getJson(handle.url, apiPath('/high-scores?type=human'))).body,
    )
    const row = table.scores.find((entry) => entry[0] === imported.sessionId)
    assert.ok(row)
    assert.equal(row[1], 'Ada')
    assert.equal(row[2], imported.score)
    assert.equal(row[4], 'human')

    const both = HighScoreListSchema.parse(
      (await getJson(handle.url, apiPath('/high-scores?type=both'))).body,
    )
    assert.ok(both.scores.some((entry) => entry[0] === imported.sessionId))
  } finally {
    await handle.close()
    storage.close()
  }
})

test('a repeated import stores a second session', async () => {
  const storage = createInMemoryStorage()
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const account = await registerTestAccount(handle, 'Ada')
    const body = buildFinishedImportBody()

    const first = SessionImportSchema.parse(
      await (
        await postAs(handle.url, apiPath('/session-imports'), body, account.token)
      ).json(),
    )
    const second = SessionImportSchema.parse(
      await (
        await postAs(handle.url, apiPath('/session-imports'), body, account.token)
      ).json(),
    )

    assert.notEqual(first.sessionId, second.sessionId)
    const sessionIds = (await storage.sessions.load()).sessions.map(
      (entry) => entry.sessionId,
    )
    assert.ok(sessionIds.includes(first.sessionId))
    assert.ok(sessionIds.includes(second.sessionId))
  } finally {
    await handle.close()
    storage.close()
  }
})

test('an import refuses a bad body', async () => {
  const storage = createInMemoryStorage()
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const account = await registerTestAccount(handle, 'Ada')
    const body = buildFinishedImportBody()

    const badAction = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { ...body, pieces: ['LTX'] },
      account.token,
    )
    await assertRejection(badAction, 400, /Piece actions/)

    const extraKey = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { ...body, score: 999 },
      account.token,
    )
    assert.equal(extraKey.status, 400)

    const bodyName = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { ...body, name: 'Ada' },
      account.token,
    )
    assert.equal(bodyName.status, 400)

    const badLevel = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { ...body, openingLevel: 11 },
      account.token,
    )
    assert.equal(badLevel.status, 400)

    const shortIds = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { ...body, pieceIds: body.pieceIds.slice(0, body.pieces.length) },
      account.token,
    )
    await assertRejection(shortIds, 400, /one id more/)

    const noToken = await post(handle.url, apiPath('/session-imports'), body)
    assert.equal(noToken.status, 401)
    assert.equal(noToken.headers.get('www-authenticate'), 'Bearer')
  } finally {
    await handle.close()
    storage.close()
  }
})

test('an import refuses a session that is still active', async () => {
  const storage = createInMemoryStorage()
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const account = await registerTestAccount(handle, 'Bob')
    const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 0 })

    const response = await postAs(
      handle.url,
      apiPath('/session-imports'),
      {
        openingLevel: 1,
        pieceIds: [...game.pieceIds],
        pieces: ['H'],
      },
      account.token,
    )

    assert.equal(response.status, 409)
    assert.deepEqual(await response.json(), {
      message: 'Imported session did not reach game over.',
    })
    const sessionIds = (await storage.sessions.load()).sessions.map(
      (entry) => entry.sessionId,
    )
    assert.equal(sessionIds.length, 0)
  } finally {
    await handle.close()
    storage.close()
  }
})

test('a failed import write answers 500 and stores no row', async () => {
  const base = createInMemoryStorage()
  let rejectWrites = false
  const storage = {
    ...base,
    sessions: {
      ...base.sessions,
      async create(log) {
        if (rejectWrites) {
          throw new Error('session write failed')
        }
        return base.sessions.create(log)
      },
    },
  }
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const account = await registerTestAccount(handle, 'Ada')
    const body = buildFinishedImportBody()

    rejectWrites = true
    const rowCountBefore = (
      HighScoreListSchema.parse(
        (await getJson(handle.url, apiPath('/high-scores?type=human'))).body,
      ).scores.length
    )
    const response = await postAs(
      handle.url,
      apiPath('/session-imports'),
      body,
      account.token,
    )
    assert.equal(response.status, 500)

    const table = HighScoreListSchema.parse(
      (await getJson(handle.url, apiPath('/high-scores?type=human'))).body,
    )
    assert.equal(table.scores.length, rowCountBefore)
  } finally {
    await handle.close()
    base.close()
  }
})
test('a replay import lands on the stored game', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const account = await registerTestAccount(handle, 'Ada')
    const body = buildFinishedImportBody()
    const created = SessionImportSchema.parse(
      await (
        await postAs(
          handle.url,
          apiPath('/session-imports'),
          body,
          account.token,
        )
      ).json(),
    )
    assert.equal(created.stored, true)

    const target = ReplayTargetSchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/high-scores/${created.sessionId}/replay`),
        )
      ).body,
    )
    const replayBody = { ...body, gameId: target.game.id }
    assert.deepEqual(decodePieceIds(target.game.pieceIds), [...body.pieceIds])

    // an equal replay writes nothing
    const equal = await postAs(
      handle.url,
      apiPath('/session-imports'),
      replayBody,
      account.token,
    )
    assert.equal(equal.status, 200)
    const equalAnswer = SessionImportSchema.parse(await equal.json())
    assert.equal(equalAnswer.stored, false)
    assert.equal(equalAnswer.replacedSessionId, undefined)
    assert.notEqual(equalAnswer.sessionId, created.sessionId)

    // a body whose sequence differs from the stored one answers 400
    const wrongIds = [
      (body.pieceIds[0] + 1) % PIECE_CATALOG.length,
      ...body.pieceIds.slice(1),
    ]
    const mismatch = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { ...replayBody, pieceIds: wrongIds },
      account.token,
    )
    assert.equal(mismatch.status, 400)
    assert.deepEqual(await mismatch.json(), {
      message: 'Replay piece ids do not match the stored game.',
    })

    // a longer sequence changes nothing while the replay scores no higher
    const longerIds = [...body.pieceIds, 0, 0]
    const longer = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { ...replayBody, pieceIds: longerIds },
      account.token,
    )
    assert.equal(longer.status, 200)
    const unchanged = ReplayTargetSchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/high-scores/${created.sessionId}/replay`),
        )
      ).body,
    )
    assert.deepEqual(decodePieceIds(unchanged.game.pieceIds), [...body.pieceIds])

    // a stored replay that outlasts the stored sequence extends the game
    const better = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { ...replayBody, pieceIds: longerIds, openingLevel: 9 },
      account.token,
    )
    assert.equal(better.status, 201)
    const betterAnswer = SessionImportSchema.parse(await better.json())
    assert.equal(betterAnswer.stored, true)
    // the stored replay replaces the older session of that user and game
    assert.equal(betterAnswer.replacedSessionId, created.sessionId)
    const extended = ReplayTargetSchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/high-scores/${betterAnswer.sessionId}/replay`),
        )
      ).body,
    )
    assert.deepEqual(decodePieceIds(extended.game.pieceIds), longerIds)

    // an unknown game answers 404
    const unknownGame = await postAs(
      handle.url,
      apiPath('/session-imports'),
      { ...body, gameId: UNKNOWN_UUID_V7 },
      account.token,
    )
    assert.equal(unknownGame.status, 404)

    // an engine body without a game creates one, and a seed fits the board width
    const noGame = await post(handle.url, apiPath('/session-imports'), {
      ...body,
      engineId: 'delphi5',
      seedColumn: 0,
    })
    assert.equal(noGame.status, 201)
    const noGameAnswer = SessionImportSchema.parse(await noGame.json())
    assert.equal(noGameAnswer.stored, true)
    const noGameTarget = ReplayTargetSchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/high-scores/${noGameAnswer.sessionId}/replay`),
        )
      ).body,
    )
    assert.notEqual(noGameTarget.game.id, target.game.id)
    assertUuidV7(noGameTarget.game.id)
    const aiTable = HighScoreListSchema.parse(
      (await getJson(handle.url, apiPath('/high-scores?type=ai'))).body,
    )
    assert.ok(
      aiTable.scores.some((entry) => entry[0] === noGameAnswer.sessionId),
    )

    const noSeed = await post(handle.url, apiPath('/session-imports'), {
      ...body,
      engineId: 'delphi5',
    })
    assert.equal(noSeed.status, 400)

    const badSeed = await post(
      handle.url,
      apiPath('/session-imports'),
      {
        ...body,
        gameId: target.game.id,
        engineId: 'delphi5',
        seedColumn: target.game.width,
      },
    )
    assert.equal(badSeed.status, 400)

    const unknownEngine = await post(handle.url, apiPath('/session-imports'), {
      ...body,
      gameId: target.game.id,
      engineId: 'no-such-engine',
      seedColumn: 0,
    })
    assert.equal(unknownEngine.status, 404)
    assert.deepEqual(await unknownEngine.json(), {
      message: 'Demo engine no-such-engine was not found.',
    })
  })
})

test('a demo replay import names its engine and needs no token', async () => {
  const storage = createInMemoryStorage()
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 0 })
  await storage.games.create(game)
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const engine = demoEngineRegistry
      .list()
      .find((entry) => entry.id === 'delphi5')
    assert.ok(engine)

    const seedColumn = 0
    const played = playDemoSession({
      engine,
      game,
      session: createDemoSession({
        id: uuidv7(),
        userId: uuidv7(),
        game,
        level: DEFAULT_DEMO_STARTING_LEVEL,
        seedColumn,
      }),
    })
    assert.equal(played.session.status, 'game-over')
    assert.ok(played.game.pieceIds.length > played.log.pieces.length)

    const body = {
      openingLevel: DEFAULT_DEMO_STARTING_LEVEL,
      pieceIds: [...played.game.pieceIds],
      pieces: played.log.pieces.map((piece) => piece.actions),
      gameId: game.id,
      engineId: 'delphi5',
      seedColumn,
    }

    // no Authorization header: the player is the AI user of the engine
    const response = await post(handle.url, apiPath('/session-imports'), body)
    assert.equal(response.status, 201)
    const stored = SessionImportSchema.parse(await response.json())
    assert.equal(stored.stored, true)

    const aiTable = HighScoreListSchema.parse(
      (await getJson(handle.url, apiPath('/high-scores?type=ai'))).body,
    )
    const aiRow = aiTable.scores.find(
      (entry) => entry[0] === stored.sessionId,
    )
    assert.ok(aiRow)
    assert.equal(aiRow[1], 'Delphi 5')
    assert.equal(aiRow[4], 'ai')

    const humanTable = HighScoreListSchema.parse(
      (await getJson(handle.url, apiPath('/high-scores?type=human'))).body,
    )
    assert.deepEqual(humanTable.scores, [])

    // the stored result carries the seed column of the rail board
    const loaded = await storage.sessions.load()
    assert.deepEqual(loaded.sessions, [])
    const storedResult = loaded.results.find(
      (result) => result.id === stored.sessionId,
    )
    assert.ok(storedResult)
    assert.equal(storedResult.seedColumn, seedColumn)
    assert.equal(storedResult.level, DEFAULT_DEMO_STARTING_LEVEL)
    assert.equal(storedResult.status, 'game-over')
  } finally {
    await handle.close()
    storage.close()
  }
})



test('the score reads change no stored row', async () => {
  const base = createInMemoryStorage()
  const writes = { create: 0, save: 0, saveResult: 0, submit: 0, replace: 0 }
  let repositoryReadCount = 0
  const storage = {
    users: {
      ...base.users,
      create: async (user) => {
        writes.create += 1
        return base.users.create(user)
      },
      save: async (user) => {
        writes.save += 1
        return base.users.save(user)
      },
    },
    games: {
      ...base.games,
      create: async (game) => {
        writes.create += 1
        return base.games.create(game)
      },
      save: async (game) => {
        writes.save += 1
        return base.games.save(game)
      },
    },
    sessions: {
      ...base.sessions,
      create: async (log) => {
        writes.create += 1
        return base.sessions.create(log)
      },
      save: async (log) => {
        writes.save += 1
        return base.sessions.save(log)
      },
      saveResult: async (result) => {
        writes.saveResult += 1
        return base.sessions.saveResult(result)
      },
    },
    highScores: {
      ...base.highScores,
      load: async () => {
        repositoryReadCount += 1
        return base.highScores.load()
      },
      submit: async (entry, tableLimit) => {
        writes.submit += 1
        return base.highScores.submit(entry, tableLimit)
      },
      replace: async (entries, tableLimit) => {
        writes.replace += 1
        return base.highScores.replace(entries, tableLimit)
      },
    },
    credentials: base.credentials,
    tokens: base.tokens,
    close: () => base.close(),
  }
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: {
      storage,
      demoEngines: [stubDemoEngine('alpha', () => 'H')],
      selectPieceId: () => 0,
    },
  })

  try {
    const runResponse = await post(handle.url, apiPath('/demo-runs'), {
      gameCount: 1,
    })
    const run = await runResponse.json()
    await waitForDemoRun(handle.url, run.id)
    const list = await getJson(handle.url, apiPath('/high-scores?type=ai'))
    const row = list.body.scores[0]

    const snapshot = async () =>
      JSON.stringify([
        await base.users.load(),
        await base.games.load(),
        await base.sessions.load(),
        await base.highScores.load(),
      ])
    const before = await snapshot()

    for (const key of Object.keys(writes)) {
      writes[key] = 0
    }
    repositoryReadCount = 0

    for (const type of ['ai', 'human']) {
      const { status } = await getJson(
        handle.url,
        apiPath(`/high-scores?type=${type}`),
      )
      assert.equal(status, 200)
    }
    const detail = await getJson(
      handle.url,
      apiPath(`/high-scores/${row[0]}`),
    )
    assert.equal(detail.status, 200)

    const game = await getJson(
      handle.url,
      apiPath(`/high-scores/${row[0]}/game?type=ai`),
    )
    assert.equal(game.status, 200)
    assert.equal(game.body.scores.length, 1)

    const replay = await getJson(
      handle.url,
      apiPath(`/games/${detail.body.gameId}/replays`),
    )
    assert.equal(replay.status, 200)
    assert.deepEqual(replay.body.bestSessions, [])

    assert.deepEqual(writes, {
      create: 0,
      save: 0,
      saveResult: 0,
      submit: 0,
      replace: 0,
    })
    assert.equal(repositoryReadCount, 0)
    assert.equal(await snapshot(), before)
  } finally {
    await handle.close()
    base.close()
  }
})


test('a high-score write failure fails the request and keeps the log', async () => {
  const base = createInMemoryStorage()
  const storage = {
    users: base.users,
    games: base.games,
    sessions: base.sessions,
    highScores: {
      async load() {
        return { entries: [] }
      },
      async submit() {
        throw new Error('high score write failed')
      },
      async replace() {},
    },
    credentials: base.credentials,
    tokens: base.tokens,
    close() {
      base.close()
    },
  }
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage, selectPieceId: () => 0 },
  })

  try {
    const account = await registerTestAccount(handle, 'Ada')
    const response = await postAs(
      handle.url,
      apiPath('/session-imports'),
      buildFinishedImportBody(),
      account.token,
    )

    assert.equal(response.status, 500)
    assert.deepEqual(await response.json(), {
      message: 'Internal server error.',
    })
    assert.equal((await storage.sessions.load()).sessions.length, 1)
  } finally {
    await handle.close()
    storage.close()
  }
})

test('a demo run writes one AI high-score row per engine session', async () => {
  const storage = createInMemoryStorage()
  const highScores = new HighScoreService(
    storage.highScores,
    () => fixedHighScoreDate(),
  )
  const engines = [
    stubDemoEngine('alpha', () => 'H'),
    stubDemoEngine('beta', () => 'H'),
  ]
  const service = new DemoRunService(
    uuidv7,
    demoRunOptions({
      storage,
      highScores,
      engines,
      selectPieceId: () => 0,
      resolveEngineUserName: (engineId) => `AI ${engineId}`,
    }),
  )

  try {
    const run = service.startRun(1)
    await service.whenIdle()
    const snapshot = service.getRun(run.id)
    assert.equal(snapshot.status, 'completed')

    const rows = (await storage.highScores.load()).entries
    assert.equal(rows.length, 2)
    assert.deepEqual(
      rows.map((row) => row.name).sort(),
      ['AI alpha', 'AI beta'],
    )

    for (const row of rows) {
      assert.equal(row.type, 'ai')
      assert.equal(row.achievedAt, FIXED_HIGH_SCORE_DATE)
      const engineId = row.name === 'AI alpha' ? 'alpha' : 'beta'
      const standing = snapshot.games[0].standings.find(
        (entry) => entry.engineId === engineId,
      )
      assert.equal(row.score, standing.points)
    }
  } finally {
    storage.close()
  }
})

test('a high-score failure fails a demo run', async () => {
  const storage = createInMemoryStorage()
  const highScores = {
    async submit() {
      throw new Error('high score write failed')
    },
  }
  const service = new DemoRunService(
    uuidv7,
    demoRunOptions({
      storage,
      highScores,
      engines: [stubDemoEngine('alpha', () => 'H')],
      selectPieceId: () => 0,
    }),
  )

  try {
    const run = service.startRun(1)
    await service.whenIdle()
    const snapshot = service.getRun(run.id)
    assert.equal(snapshot.status, 'failed')
    assert.match(snapshot.error, /high score write failed/)
    assert.equal((await storage.sessions.load()).results.length, 1)
  } finally {
    storage.close()
  }
})

test('the AI high-score table lists finished demo sessions', async () => {
  const clock = fixedHighScoreDate()
  const engines = [
    stubDemoEngine('alpha', () => 'H'),
    stubDemoEngine('beta', () => 'H'),
  ]
  await withServerContext(
    {
      demoEngines: engines,
      selectPieceId: () => 0,
      highScoreClock: () => clock,
    },
    async (handle) => {
      const response = await post(handle.url, apiPath('/demo-runs'), {
        gameCount: 1,
      })
      assert.equal(response.status, 202)
      const run = await response.json()
      await waitForDemoRun(handle.url, run.id)

      const { status, body } = await getJson(
        handle.url,
        apiPath('/high-scores?type=ai'),
      )
      assert.equal(status, 200)

      const rawResponse = await fetch(apiUrl(handle.url, '/high-scores?type=ai'))
      assert.match(
        rawResponse.headers.get('content-type') ?? '',
        /application\/json/,
      )

      const parsed = HighScoreListSchema.parse(body)
      assert.equal(parsed.type, 'ai')
      assert.equal(parsed.scores.length, 2)
      for (const entry of parsed.scores) {
        assert.equal(entry.length, 5)
        assertUuidV7(entry[0])
        assert.equal(typeof entry[2], 'number')
        assert.equal(decodeTimestamp(entry[3]), Date.parse(clock.toISOString()))
        assert.equal(entry[4], 'ai')
      }
      assert.deepEqual(
        parsed.scores.map((entry) => entry[1]).sort(),
        ['Engine alpha', 'Engine beta'],
      )
    },
  )
})


test('the high-score list schema accepts five positions only', () => {
  const entry = {
    sessionId: uuidv7(),
    name: 'Ada',
    score: 10,
    achievedAt: FIXED_HIGH_SCORE_DATE,
  }
  const positions = [
    entry.sessionId,
    entry.name,
    entry.score,
    encodeTimestamp(Date.parse(entry.achievedAt)),
    'human',
  ]

  assert.equal(
    HighScoreListSchema.safeParse({
      type: 'human',
      scores: [positions.slice(0, 4)],
    }).success,
    false,
  )
  assert.equal(
    HighScoreListSchema.safeParse({ type: 'human', scores: [positions] }).success,
    true,
  )
  assert.equal(
    HighScoreListSchema.safeParse({
      type: 'human',
      scores: [[entry.sessionId, entry.name, 10, positions[3], 'bot']],
    }).success,
    false,
  )
  assert.equal(
    HighScoreListSchema.safeParse({ type: 'bot', scores: [] }).success,
    false,
  )
  assert.equal(
    HighScoreListSchema.safeParse({ type: 'both', scores: [] }).success,
    true,
  )
})

test('a compact high-score entry saves 48 characters of a row', () => {
  const row = {
    sessionId: '018f0f3a-4a3f-7000-8000-000000000000',
    name: 'Ada',
    score: 1200,
    achievedAt: '2026-11-29T10:00:00.000Z',
    type: 'human',
  }
  const legacy = JSON.stringify({
    sessionId: row.sessionId,
    name: row.name,
    score: row.score,
    achievedAt: row.achievedAt,
  })
  const compact = JSON.stringify([
    row.sessionId,
    row.name,
    row.score,
    encodeTimestamp(Date.parse(row.achievedAt)),
    row.type,
  ])

  assert.equal(legacy.length, 118)
  assert.equal(compact.length, 70)
})

test('GET /v1/high-scores/{sessionId} expands a row into its statistics', async () => {
  const clock = fixedHighScoreDate()
  const storage = createInMemoryStorage()
  const handle = await startDemoServer({
    storage,
    highScoreClock: () => clock,
  })

  try {
    const runResponse = await post(handle.url, apiPath('/demo-runs'), {
      gameCount: 2,
    })
    assert.equal(runResponse.status, 202)
    const run = await runResponse.json()
    const finished = await waitForDemoRun(handle.url, run.id)
    assert.equal(finished.games.length, 2)

    const firstGameId = finished.games[0].id
    const sessionResults = (await storage.sessions.load()).results
    const sessionGame = new Map(
      sessionResults.map((result) => [result.id, result.gameId]),
    )
    const list = await getJson(handle.url, apiPath('/high-scores?type=ai'))
    assert.equal(list.status, 200)
    assert.equal(list.body.scores[0].length, 5)
    assert.equal(list.body.scores[0][4], 'ai')
    const row = list.body.scores.find(
      (entry) => sessionGame.get(entry[0]) === firstGameId,
    )
    assert.ok(row)

    const { status, body } = await getJson(
      handle.url,
      apiPath(`/high-scores/${row[0]}`),
    )
    assert.equal(status, 200)
    const detail = HighScoreDetailSchema.parse(body)

    assert.equal(detail.sessionId, row[0])
    assert.equal(detail.name, row[1])
    assert.equal(detail.score, row[2])
    assert.equal(decodeTimestamp(row[3]), Date.parse(clock.toISOString()))
    assert.equal(detail.achievedAt, clock.toISOString())
    assert.equal(detail.type, 'ai')
    assert.equal(detail.gameId, firstGameId)
    assert.equal(detail.statistics.score, row[2])
    assert.equal('pieceCounts' in detail.statistics, false)
    assert.equal('game' in detail, false)

    assert.equal(detail.bestSessions.length, 2)
    for (const entry of detail.bestSessions) {
      assert.equal(sessionGame.get(entry.sessionId), firstGameId)
      assert.equal(entry.achievedAt, clock.toISOString())
      assert.equal(entry.type, 'ai')
      assert.equal('log' in entry, false)
      assert.equal('actions' in entry, false)
      assert.equal('engineId' in entry, false)
      assert.equal('level' in entry, false)
      assert.equal('seedColumn' in entry, false)
    }

    const gameRead = await getJson(
      handle.url,
      apiPath(`/high-scores/${row[0]}/game?type=ai`),
    )
    assert.equal(gameRead.status, 200)
    const gameList = GameHighScoreListSchema.parse(gameRead.body)
    assert.equal(gameList.gameId, firstGameId)
    assert.equal(gameList.scores.length, 2)
    assert.equal(gameList.scores.every((entry) => entry[4] === 'ai'), true)

    const replayTarget = await getJson(
      handle.url,
      apiPath(`/high-scores/${row[0]}/replay`),
    )
    assert.equal(replayTarget.status, 200)
    const target = ReplayTargetSchema.parse(replayTarget.body)
    assert.equal(target.sessionId, row[0])
    assert.equal(target.game.id, firstGameId)
    assert.equal(target.level, DEFAULT_DEMO_STARTING_LEVEL)
  } finally {
    await handle.close()
    storage.close()
  }
})

test('GET /v1/games/{gameId}/replays returns the game and no AI logs', async () => {
  const storage = createInMemoryStorage()
  const handle = await startDemoServer({ storage })

  try {
    const runResponse = await post(handle.url, apiPath('/demo-runs'), {
      gameCount: 2,
    })
    assert.equal(runResponse.status, 202)
    const run = await runResponse.json()
    const finished = await waitForDemoRun(handle.url, run.id)

    const firstGameId = finished.games[0].id
    const { status, body } = await getJson(
      handle.url,
      apiPath(`/games/${firstGameId}/replays`),
    )
    assert.equal(status, 200)
    const replay = GameReplaySchema.parse(body)

    const storedGames = (await storage.games.load()).games
    const storedGame = storedGames.find((game) => game.id === firstGameId)
    assert.ok(storedGame)
    assert.deepEqual(replay.game, {
      id: storedGame.id,
      name: storedGame.name,
      width: storedGame.board.width,
      height: storedGame.board.height,
      board: storedGame.board.rows
        .flat()
        .map((cell) => (cell.isOccupied ? '1' : '0'))
        .join(''),
      pieceIds: Buffer.from(storedGame.pieceIds).toString('base64'),
    })
    const decodedPieceIds = [...Buffer.from(replay.game.pieceIds, 'base64')]
    assert.deepEqual(decodedPieceIds, storedGame.pieceIds)
    assert.deepEqual(replay.bestSessions, [])
  } finally {
    await handle.close()
    storage.close()
  }
})

test('a human game starts on the game of the replay read', async () => {
  const storage = createInMemoryStorage()
  const handle = await startDemoServer({ storage })

  try {
    const runResponse = await post(handle.url, apiPath('/demo-runs'), {
      gameCount: 1,
    })
    const run = await runResponse.json()
    await waitForDemoRun(handle.url, run.id)
    const list = await getJson(handle.url, apiPath('/high-scores?type=ai'))
    const row = list.body.scores[0]
    const detail = (
      await getJson(handle.url, apiPath(`/high-scores/${row[0]}`))
    ).body
    const replay = GameReplaySchema.parse(
      (await getJson(handle.url, apiPath(`/games/${detail.gameId}/replays`)))
        .body,
    )

    const user = await createTestUser(handle, 'Grace')
    const response = await post(handle.url, apiPath('/game-sessions'), {
      userId: user.id,
      gameId: replay.game.id,
    })
    assert.equal(response.status, 201)
    const session = PentixGameSessionSchema.parse(await response.json())
    assert.equal(session.gameId, replay.game.id)
    for (const entry of replay.bestSessions) {
      assert.notEqual(session.id, entry.sessionId)
    }
    assert.equal(replay.game.width, session.width)
    assert.equal(replay.game.height, session.height)
    assert.equal(
      replay.game.board,
      decodeBoardCells(session.width, session.height, session.cells)
        .rows.flat()
        .map((cell) => (cell.isOccupied ? '1' : '0'))
        .join(''),
    )
  } finally {
    await handle.close()
    storage.close()
  }
})


test('the detail returns at most the requested best-session count', async () => {
  const engineIds = [
    'alpha',
    'beta',
    'gamma',
    'delta',
    'epsilon',
    'zeta',
    'eta',
    'theta',
    'iota',
  ]
  const storage = createInMemoryStorage()
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: {
      storage,
      demoEngines: engineIds.map((engineId) =>
        stubDemoEngine(engineId, () => 'H'),
      ),
      selectPieceId: () => 0,
      highScoreClock: () => fixedHighScoreDate(),
    },
  })

  try {
    const runResponse = await post(handle.url, apiPath('/demo-runs'), {
      gameCount: 1,
    })
    const run = await runResponse.json()
    await waitForDemoRun(handle.url, run.id)
    const list = await getJson(handle.url, apiPath('/high-scores?type=ai'))
    assert.equal(list.body.scores.length, 9)
    const row = list.body.scores[0]

    const all = HighScoreDetailSchema.parse(
      (await getJson(handle.url, apiPath(`/high-scores/${row[0]}`))).body,
    )
    assert.equal(all.bestSessions.length, DEFAULT_BEST_SESSION_COUNT)
    const scored = all.bestSessions.map((entry) => entry.score)
    assert.deepEqual(scored, [...scored].sort((a, b) => b - a))

    const limited = HighScoreDetailSchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/high-scores/${row[0]}?bestSessionCount=3`),
        )
      ).body,
    )
    assert.equal(limited.bestSessions.length, 3)
    assert.deepEqual(
      limited.bestSessions.map((entry) => entry.sessionId),
      all.bestSessions.slice(0, 3).map((entry) => entry.sessionId),
    )

    const replay = GameReplaySchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/games/${all.gameId}/replays?bestSessionCount=3`),
        )
      ).body,
    )
    assert.deepEqual(replay.bestSessions, [])
  } finally {
    await handle.close()
    storage.close()
  }
})

test('the detail ranks best sessions by score, date, then session id', async () => {
  const S1 = '018f0000-0000-7000-8000-000000000001'
  const S2 = '018f0000-0000-7000-8000-000000000002'
  const S3 = '018f0000-0000-7000-8000-000000000003'
  const S4 = '018f0000-0000-7000-8000-000000000004'
  const S5 = '018f0000-0000-7000-8000-000000000005'
  const S6 = '018f0000-0000-7000-8000-000000000006'
  const gameA = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
  const gameB = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
  const users = new Map()
  for (const name of ['Alpha', 'Beta', 'Gamma']) {
    users.set(
      name,
      createUser({
        id: uuidv7(),
        name,
        type: 'ai',
        engineId: name.toLowerCase(),
      }),
    )
  }

  const payload = new Map()
  const addSession = (sessionId, game, score, userName, achievedAt) => {
    const user = users.get(userName)
    payload.set(sessionId, {
      session: {
        id: sessionId,
        userId: user.id,
        gameId: game.id,
        status: 'game-over',
        statistics: {
          score,
          level: 9,
          clearedLines: score + 1,
          blocks: score + 2,
          actions: { moves: 1, rotates: 1, drops: 0 },
        },
      },
      log: {
        sessionId,
        userId: user.id,
        gameId: game.id,
        level: 9,
        seedColumn: 7,
        pieces: [{ pieceId: 3, actions: 'LCT' }],
      },
      user,
      achievedAt,
    })
  }

  addSession(S1, gameA, 800, 'Alpha', '2026-11-28T12:00:00.000Z')
  addSession(S2, gameA, 1200, 'Beta', '2026-11-28T11:00:00.000Z')
  addSession(S3, gameA, 1200, 'Gamma', '2026-11-28T10:00:00.000Z')
  addSession(S4, gameB, 5000, 'Alpha', '2026-11-28T09:00:00.000Z')
  addSession(S5, gameA, 0, 'Beta', undefined)

  const storage = createInMemoryStorage()
  for (const sessionId of [S1, S2, S3, S4]) {
    const record = payload.get(sessionId)
    await storage.highScores.submit(
      {
        sessionId,
        userId: record.user.id,
        name: record.user.name,
        type: 'ai',
        score: record.session.statistics.score,
        achievedAt: record.achievedAt,
      },
      HIGH_SCORE_TABLE_SIZE,
    )
  }

  const highScores = new HighScoreService(storage.highScores)
  await highScores.load()
  const lifecycle = fakeLifecycle([...payload.values()], [gameA, gameB])

  try {
    const detail = buildHighScoreDetail(
      lifecycle,
      highScores,
      S2,
      DEFAULT_BEST_SESSION_COUNT,
    )
    assert.equal(detail.gameId, gameA.id)
    assert.equal(detail.score, 1200)
    assert.equal(detail.type, 'ai')
    assert.equal(detail.statistics.score, 1200)
    assert.equal(detail.statistics.level, 9)
    assert.equal(detail.statistics.clearedLines, 1201)
    assert.equal(detail.statistics.blocks, 1202)
    assert.equal('pieceCounts' in detail.statistics, false)
    assert.equal('game' in detail, false)
    assert.deepEqual(
      detail.bestSessions.map((entry) => entry.sessionId),
      [S3, S2, S1, S5],
    )
    assert.equal(
      detail.bestSessions.at(-1).achievedAt,
      achievedAtFromSessionId(S5),
    )
    const firstSession = detail.bestSessions[0]
    assert.equal(firstSession.type, 'ai')
    assert.equal(firstSession.score, 1200)
    assert.equal(firstSession.clearedLines, 1201)
    assert.equal(firstSession.blocks, 1202)
    assert.equal(firstSession.name, 'Gamma')
    assert.equal('log' in firstSession, false)
    assert.equal('actions' in firstSession, false)

    const limited = buildHighScoreDetail(lifecycle, highScores, S2, 3)
    assert.deepEqual(
      limited.bestSessions.map((entry) => entry.sessionId),
      [S3, S2, S1],
    )

    const otherGame = buildHighScoreDetail(lifecycle, highScores, S4, 9)
    assert.deepEqual(
      otherGame.bestSessions.map((entry) => entry.sessionId),
      [S4],
    )

    assert.equal(buildHighScoreDetail(lifecycle, highScores, uuidv7(), 9), undefined)

    const replay = buildGameReplay(
      lifecycle,
      highScores,
      gameA.id,
      DEFAULT_BEST_SESSION_COUNT,
    )
    assert.deepEqual(replay.game, {
      id: gameA.id,
      name: gameA.name,
      width: gameA.board.width,
      height: gameA.board.height,
      board: '0'.repeat(gameA.board.width * gameA.board.height),
      pieceIds: Buffer.from(gameA.pieceIds).toString('base64'),
    })
    assert.deepEqual(
      [...Buffer.from(replay.game.pieceIds, 'base64')],
      gameA.pieceIds,
    )
    assert.deepEqual(
      replay.bestSessions.map((entry) => entry.sessionId),
      [S3, S2, S1, S5],
    )
    const firstReplaySession = replay.bestSessions[0]
    assert.equal(firstReplaySession.type, 'ai')
    assert.equal(firstReplaySession.level, 9)
    assert.equal(firstReplaySession.seedColumn, 7)
    assert.deepEqual(firstReplaySession.actions, ['LC'])
    assert.equal(firstReplaySession.engineId, 'gamma')
    assert.equal('log' in firstReplaySession, false)

    const replayLimited = buildGameReplay(lifecycle, highScores, gameA.id, 3)
    assert.deepEqual(
      replayLimited.bestSessions.map((entry) => entry.sessionId),
      [S3, S2, S1],
    )

    // A higher-scoring AI result without a log must not consume the cap.
    const replayLifecycle = fakeLifecycle(
      [
        ...payload.values(),
        {
          session: {
            id: S6,
            userId: users.get('Alpha').id,
            gameId: gameA.id,
            status: 'game-over',
            statistics: {
              score: 5000,
              level: 9,
              clearedLines: 0,
              blocks: 0,
              actions: { moves: 0, rotates: 0, drops: 0 },
            },
          },
          user: users.get('Alpha'),
          achievedAt: undefined,
        },
      ],
      [gameA, gameB],
    )
    const replayWithNoLog = buildGameReplay(
      replayLifecycle,
      highScores,
      gameA.id,
      3,
    )
    assert.deepEqual(
      replayWithNoLog.bestSessions.map((entry) => entry.sessionId),
      [S3, S2, S1],
    )

    const replayOtherGame = buildGameReplay(
      lifecycle,
      highScores,
      gameB.id,
      9,
    )
    assert.deepEqual(
      replayOtherGame.bestSessions.map((entry) => entry.sessionId),
      [S4],
    )

    assert.equal(buildGameReplay(lifecycle, highScores, uuidv7(), 9), undefined)
  } finally {
    storage.close()
  }
})


test('the high-score detail rejects a bad id or count', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const badId = await getJson(
      handle.url,
      apiPath('/high-scores/not-a-uuid'),
    )
    assert.equal(badId.status, 400)
    assert.deepEqual(badId.body, {
      message: 'High score session id must be a UUIDv7 value.',
    })

    for (const count of ['0', '33', '1.5']) {
      const response = await getJson(
        handle.url,
        apiPath(`/high-scores/${UNKNOWN_UUID_V7}?bestSessionCount=${count}`),
      )
      assert.equal(response.status, 400)
      assert.deepEqual(response.body, {
        message: 'High score session count must be an integer from 1 to 32.',
      })
    }

    const missing = await getJson(
      handle.url,
      apiPath(`/high-scores/${UNKNOWN_UUID_V7}`),
    )
    assert.equal(missing.status, 404)
    assert.deepEqual(missing.body, {
      message: `High score session ${UNKNOWN_UUID_V7} was not found.`,
    })
  })
})
test('the game replay rejects a bad id or count', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const badId = await getJson(
      handle.url,
      apiPath('/games/not-a-uuid/replays'),
    )
    assert.equal(badId.status, 400)
    assert.deepEqual(badId.body, {
      message: 'Game id must be a UUIDv7 value.',
    })

    for (const count of ['0', '33', '1.5']) {
      const response = await getJson(
        handle.url,
        apiPath(`/games/${UNKNOWN_UUID_V7}/replays?bestSessionCount=${count}`),
      )
      assert.equal(response.status, 400)
      assert.deepEqual(response.body, {
        message: 'High score session count must be an integer from 1 to 32.',
      })
    }

    const missing = await getJson(
      handle.url,
      apiPath(`/games/${UNKNOWN_UUID_V7}/replays`),
    )
    assert.equal(missing.status, 404)
    assert.deepEqual(missing.body, {
      message: `PentixGame ${UNKNOWN_UUID_V7} was not found.`,
    })
      })
    })



    /** Stores the high-score row that dates one finished-session record. */
    async function submitFinishedRecord(storage, record) {
      await storage.highScores.submit(
        {
          sessionId: record.session.id,
          userId: record.session.userId,
          name: record.user?.name ?? record.session.userId,
          type: record.user?.type ?? 'human',
          score: record.session.statistics.score,
          achievedAt: record.achievedAt,
        },
        HIGH_SCORE_TABLE_SIZE,
      )
    }

    /** One finished-session record for the game read tests. */
    function finishedRecord(game, user, score, achievedAt, sessionId = uuidv7()) {
      const userId = user?.id ?? uuidv7()
      return {
        session: {
          id: sessionId,
          userId,
          gameId: game.id,
          status: 'game-over',
          statistics: {
            score,
            level: 1,
            clearedLines: 0,
            blocks: 0,
            actions: { moves: 0, rotates: 0, drops: 0 },
          },
        },
        log: {
          sessionId,
          userId,
          gameId: game.id,
          pieces: [{ pieceId: 3, actions: 'H' }],
        },
        ...(user === undefined ? {} : { user }),
        achievedAt,
      }
    }

    test('the game read ranks one game and keeps one row per user', async () => {
      const gameA = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
      const gameB = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
      const alpha = createUser({
        id: uuidv7(),
        name: 'Alpha',
        type: 'ai',
        engineId: 'alpha',
      })
      const beta = createUser({
        id: uuidv7(),
        name: 'Beta',
        type: 'ai',
        engineId: 'beta',
      })
      const ada = createUser({ id: uuidv7(), name: 'Ada' })

      const best = finishedRecord(gameA, beta, 1200, '2026-11-28T12:00:00.000Z')
      const duplicate = finishedRecord(
        gameA,
        beta,
        900,
        '2026-11-28T13:00:00.000Z',
      )
      const records = [
        best,
        duplicate,
        finishedRecord(gameA, alpha, 1100, '2026-11-28T11:00:00.000Z'),
        finishedRecord(gameA, ada, 700, '2026-11-28T10:00:00.000Z'),
        finishedRecord(gameA, undefined, 100, '2026-11-28T09:00:00.000Z'),
        finishedRecord(gameB, alpha, 5000, '2026-11-28T08:00:00.000Z'),
      ]
      const storage = createInMemoryStorage()
      for (const record of records) {
        await submitFinishedRecord(storage, record)
      }

      const highScores = new HighScoreService(storage.highScores)
      await highScores.load()
      const lifecycle = fakeLifecycle(records, [gameA, gameB])

      try {
        const both = buildGameHighScores(
          lifecycle,
          highScores,
          best.session.id,
          'both',
        )
        assert.equal(both.gameId, gameA.id)
        assert.equal(both.type, 'both')
        assert.deepEqual(
          both.scores.map((row) => [row.score, row.type]),
          [
            [1200, 'ai'],
            [1100, 'ai'],
            [700, 'human'],
            [100, 'human'],
          ],
        )
        assert.equal(new Set(both.scores.map((row) => row.sessionId)).size, 4)
        const gone = both.scores.at(-1)
        assert.equal(gone.name, records[4].session.userId)

        const human = buildGameHighScores(
          lifecycle,
          highScores,
          duplicate.session.id,
          'human',
        )
        assert.deepEqual(
          human.scores.map((row) => row.score),
          [700, 100],
        )

        const ai = buildGameHighScores(
          lifecycle,
          highScores,
          best.session.id,
          'ai',
        )
        assert.deepEqual(
          ai.scores.map((row) => row.score),
          [1200, 1100],
        )

        const otherGame = buildGameHighScores(
          lifecycle,
          highScores,
          records[5].session.id,
          'both',
        )
        assert.deepEqual(
          otherGame.scores.map((row) => row.score),
          [5000],
        )

        assert.equal(
          buildGameHighScores(lifecycle, highScores, uuidv7(), 'both'),
          undefined,
        )
      } finally {
        storage.close()
      }
})

test('the game read caps at twenty rows after the dedupe', async () => {
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
  const records = []
  for (let index = 0; index < 25; index += 1) {
    const user = createUser({ id: uuidv7(), name: `User ${index}` })
    records.push(
      finishedRecord(
        game,
        user,
        1000 - index,
        `2026-11-28T${String(index).padStart(2, '0')}:00:00.000Z`,
      ),
    )
  }

  records.push(
    finishedRecord(
      game,
      records[0].user,
      999,
      '2026-11-28T23:00:00.000Z',
    ),
  )

  const storage = createInMemoryStorage()
  for (const record of records) {
    await submitFinishedRecord(storage, record)
  }
  const highScores = new HighScoreService(storage.highScores)
  await highScores.load()
  const lifecycle = fakeLifecycle(records, [game])

  try {
    const list = buildGameHighScores(
      lifecycle,
      highScores,
      records[0].session.id,
      'both',
    )
    assert.equal(GAME_HIGH_SCORE_ROW_COUNT, 20)
    assert.equal(list.scores.length, 20)
    assert.equal(new Set(list.scores.map((row) => row.sessionId)).size, 20)
    assert.equal(list.scores[0].score, 1000)
    assert.equal(list.scores.at(-1).score, 981)
  } finally {
    storage.close()
  }
})

test('the game read keeps the earlier row of a tie', async () => {
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
  const user = createUser({ id: uuidv7(), name: 'Tie' })
  const later = finishedRecord(game, user, 900, '2026-11-28T14:00:00.000Z')
  const earlier = finishedRecord(game, user, 900, '2026-11-28T09:00:00.000Z')

  const storage = createInMemoryStorage()
  await submitFinishedRecord(storage, later)
  await submitFinishedRecord(storage, earlier)
  const highScores = new HighScoreService(storage.highScores)
  await highScores.load()
  const lifecycle = fakeLifecycle([later, earlier], [game])

  try {
    const list = buildGameHighScores(
      lifecycle,
      highScores,
      later.session.id,
      'both',
    )
    assert.equal(list.scores.length, 1)
    assert.equal(list.scores[0].sessionId, earlier.session.id)
    assert.equal(list.scores[0].achievedAt, '2026-11-28T09:00:00.000Z')
  } finally {
    storage.close()
  }
})

test('the game read dates a session without a row by its UUIDv7 id', async () => {
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
  const user = createUser({ id: uuidv7(), name: 'Grace' })
  const record = finishedRecord(game, user, 640, 'unused')

  const storage = createInMemoryStorage()
  const highScores = new HighScoreService(storage.highScores)
  await highScores.load()
  const lifecycle = fakeLifecycle([record], [game])

  try {
    const list = buildGameHighScores(
      lifecycle,
      highScores,
      record.session.id,
      'both',
    )
    assert.equal(list.scores.length, 1)
    assert.equal(list.scores[0].sessionId, record.session.id)
    assert.equal(
      list.scores[0].achievedAt,
      achievedAtFromSessionId(record.session.id),
    )
  } finally {
    storage.close()
  }
})

test('GET /v1/high-scores/{sessionId}/game answers the game list', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const account = await registerTestAccount(handle, 'Ada')
    const imported = SessionImportSchema.parse(
      await (
        await postAs(
          handle.url,
          apiPath('/session-imports'),
          buildFinishedImportBody(),
          account.token,
        )
      ).json(),
    )

    const { status, body } = await getJson(
      handle.url,
      apiPath(`/high-scores/${imported.sessionId}/game?type=human`),
    )
    assert.equal(status, 200)
    const list = GameHighScoreListSchema.parse(body)
    assertUuidV7(list.gameId)
    assert.equal(list.type, 'human')
    assert.equal(list.scores.length, 1)
    assert.equal(list.scores[0][0], imported.sessionId)
    assert.equal(list.scores[0][1], 'Ada')
    assert.equal(list.scores[0][2], imported.score)
    assert.equal(list.scores[0][4], 'human')

    for (const requestPath of [
      `/high-scores/${imported.sessionId}/game`,
      `/high-scores/${imported.sessionId}/game?type=bot`,
      `/high-scores/${imported.sessionId}/game?type=ai&type=human`,
    ]) {
      const response = await getJson(handle.url, apiPath(requestPath))
      assert.equal(response.status, 400)
      assert.deepEqual(response.body, {
        message: 'High score type must be one of: ai, both, human.',
      })
    }

    const badId = await getJson(
      handle.url,
      apiPath('/high-scores/not-a-uuid/game?type=human'),
    )
    assert.equal(badId.status, 400)

    const unknown = await getJson(
      handle.url,
      apiPath(`/high-scores/${UNKNOWN_UUID_V7}/game?type=human`),
    )
    assert.equal(unknown.status, 404)
    assert.deepEqual(unknown.body, {
      message: `High score session ${UNKNOWN_UUID_V7} was not found.`,
    })

    const active = await (
      await post(handle.url, apiPath('/game-sessions'), {
        userId: account.user.id,
      })
    ).json()
    const activeRead = await getJson(
      handle.url,
      apiPath(`/high-scores/${active.id}/game?type=human`),
    )
    assert.equal(activeRead.status, 404)
  })
})
test('GET /v1/high-scores/{sessionId}/replay answers the game of one row', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const account = await registerTestAccount(handle, 'Ada')
    const imported = SessionImportSchema.parse(
      await (
        await postAs(
          handle.url,
          apiPath('/session-imports'),
          buildFinishedImportBody(),
          account.token,
        )
      ).json(),
    )

    const { status, body } = await getJson(
      handle.url,
      apiPath(`/high-scores/${imported.sessionId}/replay`),
    )
    assert.equal(status, 200)
    const target = ReplayTargetSchema.parse(body)
    assert.equal(target.sessionId, imported.sessionId)
    assert.equal(target.level, 1)

    // the body carries the whole sequence and no action log
    const detail = HighScoreDetailSchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/high-scores/${imported.sessionId}`),
        )
      ).body,
    )
    const storedReplay = GameReplaySchema.parse(
      (
        await getJson(
          handle.url,
          apiPath(`/games/${detail.gameId}/replays`),
        )
      ).body,
    )
    assert.equal(target.game.id, detail.gameId)
    assert.equal(target.game.pieceIds, storedReplay.game.pieceIds)
    assert.ok(decodePieceIds(target.game.pieceIds).length >= 2)
    assert.equal('actions' in body, false)
    assert.equal('bestSessions' in body, false)
    assert.equal('board' in body.game, false)
    assert.equal('type' in body, false)

    const badId = await getJson(
      handle.url,
      apiPath('/high-scores/not-a-uuid/replay'),
    )
    assert.equal(badId.status, 400)

    const unknown = await getJson(
      handle.url,
      apiPath(`/high-scores/${UNKNOWN_UUID_V7}/replay`),
    )
    assert.equal(unknown.status, 404)
    assert.deepEqual(unknown.body, {
      message: `High score session ${UNKNOWN_UUID_V7} was not found.`,
    })
  })
})

test('a replay target answers no level when the stored log holds none', async () => {
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
  const userId = uuidv7()
  const sessionId = uuidv7()
  const log = {
    sessionId,
    userId,
    gameId: game.id,
    pieces: [{ pieceId: 3, actions: 'H' }],
  }
  const lifecycle = {
    findStoredSession: (id) =>
      id === sessionId
        ? {
            session: {
              id: sessionId,
              userId,
              gameId: game.id,
              status: 'game-over',
              statistics: {
                score: 100,
                level: 1,
                clearedLines: 0,
                blocks: 0,
                actions: { moves: 0, rotates: 0, drops: 0 },
              },
            },
            log,
            game,
          }
        : undefined,
  }

  const target = buildReplayTarget(lifecycle, sessionId)
  assert.ok(target)
  assert.equal('level' in target, false)
  assert.equal(target.game.id, game.id)
  assert.deepEqual(decodePieceIds(target.game.pieceIds), [...game.pieceIds])

  assert.equal(buildReplayTarget(lifecycle, uuidv7()), undefined)
})



test('a replay replaces the best session of its user and game', async () => {
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
  const ada = createUser({ id: uuidv7(), name: 'Ada' })
  const grace = createUser({ id: uuidv7(), name: 'Grace' })

  /** Builds one finished replay of `game` for one user. */
  function replayOf(user, score) {
    const sessionId = uuidv7()
    const session = {
      id: sessionId,
      userId: user.id,
      gameId: game.id,
      status: 'game-over',
      statistics: {
        score,
        level: 9,
        clearedLines: 0,
        blocks: 0,
        actions: { moves: 0, rotates: 0, drops: 0 },
      },
    }
    return {
      session,
      result: { ...session },
      log: {
        sessionId,
        userId: user.id,
        gameId: game.id,
        level: 9,
        pieces: [{ pieceId: 3, actions: 'H' }],
      },
      game,
      user,
    }
  }

  /** A lifecycle view over the records that the rule retains and forgets. */
  function fakeLifecycle() {
    const byId = new Map()
    return {
      records: byId,
      listGameSessions: (gameId) =>
        [...byId.values()].filter((entry) => entry.session.gameId === gameId),
      retainSession: (session, log, gameRow) => {
        byId.set(session.id, { session, log, game: gameRow })
      },
      retainResult: (result, gameRow) => {
        byId.set(result.id, { session: result, game: gameRow })
      },
      forgetSession: (sessionId) => {
        byId.delete(sessionId)
      },
    }
  }

  const storage = createInMemoryStorage()
  const highScores = new HighScoreService(storage.highScores)
  await highScores.load()
  const lifecycle = fakeLifecycle()
  const dependencies = { storage, highScores, lifecycle }

  try {
    await storage.games.create(game)
    await storage.users.create(ada)
    await storage.users.create(grace)

    // another user's finished result stays out of the rule
    const graceRecord = replayOf(grace, 1200)
    await recordReplayedSession(dependencies, graceRecord)

    const first = replayOf(ada, 900)
    const firstResult = await recordReplayedSession(dependencies, first)
    assert.deepEqual(firstResult, { stored: true })

    // an equal score stores nothing
    const equal = replayOf(ada, 900)
    assert.deepEqual(await recordReplayedSession(dependencies, equal), {
      stored: false,
    })
    assert.equal((await storage.sessions.load()).sessions.length, 2)

    // a lower score stores nothing either
    const lower = replayOf(ada, 300)
    assert.deepEqual(await recordReplayedSession(dependencies, lower), {
      stored: false,
    })
    assert.equal((await storage.sessions.load()).sessions.length, 2)

    // a higher score replaces the older log and its row
    const better = replayOf(ada, 1200)
    const betterResult = await recordReplayedSession(dependencies, better)
    assert.deepEqual(betterResult, {
      stored: true,
      replacedSessionId: first.session.id,
    })

    const storedSessionIds = (await storage.sessions.load()).sessions.map(
      (log) => log.sessionId,
    )
    assert.deepEqual(
      storedSessionIds.sort(),
      [graceRecord.session.id, better.session.id].sort(),
    )
    assert.equal(highScores.find(first.session.id), undefined)
    assert.equal(highScores.find(better.session.id).score, 1200)
    assert.equal(highScores.find(graceRecord.session.id).score, 1200)
    assert.equal(lifecycle.records.has(first.session.id), false)
    assert.equal(lifecycle.records.has(better.session.id), true)

    const best = bestFinishedSessionOfUser(
      lifecycle,
      highScores,
      game.id,
      ada.id,
    )
    assert.equal(best.sessionId, better.session.id)
    assert.equal(best.score, 1200)
    assert.equal(
      bestFinishedSessionOfUser(lifecycle, highScores, game.id, uuidv7()),
      undefined,
    )
  } finally {
    storage.close()
  }
})

test('an AI replay stores statistics and replaces the older result', async () => {
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 3 })
  const aiUser = createUser({
    id: uuidv7(),
    name: 'Engine One',
    type: 'ai',
    engineId: 'engine-one',
  })

  function replayOf(score) {
    const sessionId = uuidv7()
    const session = {
      id: sessionId,
      userId: aiUser.id,
      gameId: game.id,
      status: 'game-over',
      statistics: {
        score,
        level: 9,
        clearedLines: 0,
        blocks: 0,
        actions: { moves: 0, rotates: 0, drops: 0 },
      },
    }
    return {
      session,
      result: { ...session, level: 9, seedColumn: 0 },
      log: {
        sessionId,
        userId: aiUser.id,
        gameId: game.id,
        level: 9,
        seedColumn: 0,
        pieces: [{ pieceId: 3, actions: 'H' }],
      },
      game,
      user: aiUser,
    }
  }

  const retained = new Map()
  const lifecycle = {
    records: retained,
    listGameSessions: () => [...retained.values()],
    retainResult: (result, gameRow) => {
      retained.set(result.id, { session: result, game: gameRow })
    },
    forgetSession: (sessionId) => {
      retained.delete(sessionId)
    },
  }
  const storage = createInMemoryStorage()
  const highScores = new HighScoreService(storage.highScores)
  await highScores.load()

  try {
    await storage.games.create(game)
    await storage.users.create(aiUser)

    const first = replayOf(900)
    await recordReplayedSession({ storage, highScores, lifecycle }, first)

    const better = replayOf(1200)
    const answer = await recordReplayedSession(
      { storage, highScores, lifecycle },
      better,
    )
    assert.deepEqual(answer, {
      stored: true,
      replacedSessionId: first.session.id,
    })

    const loaded = await storage.sessions.load()
    assert.deepEqual(loaded.sessions, [])
    assert.equal(loaded.results.length, 1)
    assert.equal(loaded.results[0].id, better.session.id)
    assert.equal(loaded.results[0].statistics.score, 1200)
    assert.equal(loaded.results[0].level, 9)
    assert.equal(loaded.results[0].seedColumn, 0)
    assert.equal(highScores.find(first.session.id), undefined)
    assert.equal(highScores.find(better.session.id).score, 1200)
    assert.equal(retained.has(first.session.id), false)
    assert.equal(retained.has(better.session.id), true)

    // an equal or lower AI replay stores nothing
    assert.deepEqual(
      await recordReplayedSession(
        { storage, highScores, lifecycle },
        replayOf(1200),
      ),
      { stored: false },
    )
    assert.deepEqual(
      await recordReplayedSession(
        { storage, highScores, lifecycle },
        replayOf(300),
      ),
      { stored: false },
    )
    assert.equal((await storage.sessions.load()).results.length, 1)
  } finally {
    storage.close()
  }
})

test('a stored game with no finished session answers an empty replay', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const created = await post(handle.url, apiPath('/games'))
    assert.equal(created.status, 201)
    const game = PentixGameSchema.parse(await created.json())

    const { status, body } = await getJson(
      handle.url,
      apiPath(`/games/${game.id}/replays`),
    )
    assert.equal(status, 200)
    const replay = GameReplaySchema.parse(body)
    assert.equal(replay.game.id, game.id)
    assert.deepEqual(replay.bestSessions, [])
  })
})

test('a high-score row without a stored log answers 404', async () => {
  const storage = createInMemoryStorage()
  const orphan = highScoreEntry()
  await storage.highScores.submit(orphan, HIGH_SCORE_TABLE_SIZE)
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { storage },
  })

  try {
    const { status, body } = await getJson(
      handle.url,
      apiPath(`/high-scores/${orphan.sessionId}`),
    )
    assert.equal(status, 404)
    assert.deepEqual(body, {
      message: `High score session ${orphan.sessionId} was not found.`,
    })
  } finally {
    await handle.close()
    storage.close()
  }
})


test('SQLite keeps 1000 human rows after 1500 submissions and a reopen', async () => {

  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })

  try {
    for (let score = 0; score < 1500; score += 1) {
      await storage.highScores.submit(
        highScoreEntry({
          sessionId: `018f0000-0000-7000-8000-${String(score).padStart(12, '0')}`,
          score,
        }),
        HIGH_SCORE_TABLE_SIZE,
      )
    }
  } finally {
    storage.close()
  }

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    const entries = (await reopened.highScores.load()).entries
    assert.equal(entries.length, HIGH_SCORE_TABLE_SIZE)
    assert.equal(entries[0].score, 1499)
    assert.equal(entries.at(-1).score, 500)
  } finally {
    reopened.close()
  }
})

test('a server start backfills an empty table from stored sessions', async () => {
  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  const user = createUser({ id: uuidv7(), name: 'Ada' })
  const game = createPentixGame({ id: uuidv7(), selectPieceId: () => 0 })
  const session = createDemoSession({
    id: uuidv7(),
    userId: user.id,
    game,
    level: DEFAULT_DEMO_STARTING_LEVEL,
    seedColumn: 0,
  })
  const played = playDemoSession({
    engine: stubDemoEngine('alpha', () => 'H'),
    game,
    session,
    selectPieceId: () => 0,
  })
  assert.equal(played.session.status, 'game-over')

  try {
    await storage.users.create(user)
    await storage.games.create(played.game)
    await storage.sessions.create(played.log)
  } finally {
    storage.close()
  }

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  const handle = await startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: {
      storage: reopened,
      demoEngines: [],
      selectPieceId: () => 0,
    },
  })

  try {
    const { status, body } = await getJson(
      handle.url,
      apiPath('/high-scores?type=human'),
    )
    assert.equal(status, 200)
    assert.equal(body.scores.length, 1)
    assert.deepEqual(body.scores[0], [
      played.session.id,
      'Ada',
      played.session.statistics.score,
      encodeTimestamp(Date.parse(achievedAtFromSessionId(played.session.id))),
      'human',
    ])
  } finally {
    await handle.close()
    reopened.close()
  }
})


test('SQLite high-score storage rejects a row with a bad type', async () => {
  const temp = await createTempDataFile()
  const storage = createSqliteStorage({ dataFile: temp.dataFile })
  storage.close()

  const database = new DatabaseSync(temp.dataFile)
  database
    .prepare(
      `INSERT INTO high_scores (session_id, user_id, name, user_type, score, achieved_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      '018f0000-0000-7000-8000-000000000001',
      '018f0000-0000-7000-8000-000000000002',
      'Ada',
      'bot',
      10,
      FIXED_HIGH_SCORE_DATE,
    )
  database.close()

  const reopened = createSqliteStorage({ dataFile: temp.dataFile })
  try {
    await assert.rejects(
      reopened.highScores.load(),
      /invalid high score 018f0000-0000-7000-8000-000000000001/,
    )
  } finally {
    reopened.close()
  }
})

// --- Logging ---------------------------------------------------------------

const FIXED_LOG_CLOCK = () => new Date('2026-11-30T10:00:00.000Z')

/** Every file name of one kind, in name order. `suffix` is `-server.log`. */
async function logFileNames(directory, suffix) {
  const kind = suffix.replace(/^-/u, '').replace(/\.log$/u, '')
  const pattern = new RegExp(`-${kind}(-\\d+)?\\.log$`)
  const names = await readdir(directory)

  return names.filter((name) => pattern.test(name)).sort()
}

/** Reads one JSON-lines file. */
async function readLogLines(filePath) {
  const text = await readFile(filePath, 'utf8')

  return text
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line))
}

/** Records that one memory logger wrote. */
function loggedRecords(logger, message) {
  return logger.records.filter((record) => record.message === message)
}

test('the shipped settings name the repository logs folder', () => {
  const settings = loadPentixServerSettings({
    settingsFile: DEFAULT_SETTINGS_FILE,
    env: {},
  })

  assert.equal(
    settings.logDirectory,
    path.resolve(path.dirname(DEFAULT_SETTINGS_FILE), DEFAULT_LOG_DIRECTORY),
  )
  assert.equal(path.basename(settings.logDirectory), 'logs')
})

test('a settings file without a log directory uses the default', async () => {
  const temp = await createTempDataFile()
  const settingsFile = path.join(temp.directory, 'settings.json')
  await writeFile(
    settingsFile,
    JSON.stringify({ dataFile: 'pentix.db', backupDirectory: 'backups' }),
  )

  try {
    const settings = loadPentixServerSettings({ settingsFile, env: {} })
    assert.equal(
      settings.logDirectory,
      path.resolve(temp.directory, DEFAULT_LOG_DIRECTORY),
    )
  } finally {
  }
})

test('the environment moves the log directory', async () => {
  const temp = await createTempDataFile()
  const settingsFile = path.join(temp.directory, 'settings.json')
  const logDirectory = path.join(temp.directory, 'logs')
  await writeFile(
    settingsFile,
    JSON.stringify({
      dataFile: 'pentix.db',
      backupDirectory: 'backups',
      logDirectory: 'logs',
    }),
  )

  try {
    const settings = loadPentixServerSettings({
      settingsFile,
      env: { PENTIX_LOG_DIRECTORY: logDirectory },
    })
    assert.equal(settings.logDirectory, logDirectory)
    assert.equal(
      settings.dataFile,
      path.resolve(temp.directory, 'pentix.db'),
    )
  } finally {
  }
})

test('an empty log directory fails the settings load', async () => {
  const temp = await createTempDataFile()
  const settingsFile = path.join(temp.directory, 'settings.json')
  await writeFile(
    settingsFile,
    JSON.stringify({
      dataFile: 'pentix.db',
      backupDirectory: 'backups',
      logDirectory: '',
    }),
  )

  try {
    assert.throws(
      () => loadPentixServerSettings({ settingsFile, env: {} }),
      (error) =>
        error instanceof SettingsError && /logDirectory/.test(error.message),
    )
  } finally {
  }
})

test('the log file stamp is the UTC start instant', () => {
  assert.equal(logFileStamp(FIXED_LOG_CLOCK), '20261130-100000')
})

test('the level reader accepts a known value and defaults to info', () => {
  assert.equal(readLogLevel({ PENTIX_LOG_LEVEL: 'DEBUG' }), 'debug')
  assert.equal(readLogLevel({ PENTIX_LOG_LEVEL: 'warn' }), 'warn')
  assert.equal(readLogLevel({ PENTIX_LOG_LEVEL: 'trace' }), 'info')
  assert.equal(readLogLevel({}), 'info')
})

test('one record writes one JSON line to a stamped file', async () => {
  const temp = await createTempDataFile()
  const logger = createPinoLogger({
    service: 'pentix-server',
    logDirectory: temp.directory,
    fileName: 'server.log',
    clock: FIXED_LOG_CLOCK,
    level: 'debug',
  })

  try {
    logger.info('HTTP request', { statusCode: 200 })

    const names = await logFileNames(temp.directory, '-server.log')
    assert.deepEqual(names, ['20261130-100000-server.log'])

    const lines = await readLogLines(path.join(temp.directory, names[0]))
    assert.equal(lines.length, 1)
    assert.equal(lines[0].level, 'info')
    assert.equal(lines[0].service, 'pentix-server')
    assert.equal(lines[0].message, 'HTTP request')
    assert.deepEqual(lines[0].context, { statusCode: 200 })
    assert.match(
      lines[0].time,
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
    )
  } finally {
    logger.close()
  }
})

test('an error keeps its type, message, and stack', async () => {
  const temp = await createTempDataFile()
  const logger = createPinoLogger({
    service: 'pentix-server',
    logDirectory: temp.directory,
    fileName: 'server.log',
    clock: FIXED_LOG_CLOCK,
  })

  try {
    logger.error('Request failed', new Error('boom'))

    const names = await logFileNames(temp.directory, '-server.log')
    const [line] = await readLogLines(path.join(temp.directory, names[0]))
    assert.equal(line.err.type, 'Error')
    assert.equal(line.err.message, 'boom')
    assert.equal(typeof line.err.stack, 'string')
    assert.ok(line.err.stack.length > 0)
  } finally {
    logger.close()
  }
})

test('the level filters a record below it', async () => {
  const temp = await createTempDataFile()
  const logger = createPinoLogger({
    service: 'pentix-server',
    logDirectory: temp.directory,
    fileName: 'server.log',
    clock: FIXED_LOG_CLOCK,
    level: 'info',
  })

  try {
    logger.debug('debug line')
    logger.info('info line')

    const names = await logFileNames(temp.directory, '-server.log')
    const lines = await readLogLines(path.join(temp.directory, names[0]))
    assert.equal(lines.length, 1)
    assert.equal(lines[0].message, 'info line')
  } finally {
    logger.close()
  }
})

test('a second logger in the same second opens a second file', async () => {
  const temp = await createTempDataFile()
  const options = {
    service: 'pentix-server',
    logDirectory: temp.directory,
    fileName: 'server.log',
    clock: FIXED_LOG_CLOCK,
  }
  const first = createPinoLogger(options)
  const second = createPinoLogger(options)

  try {
    first.info('first line')
    second.info('second line')

    const names = await logFileNames(temp.directory, '-server.log')
    assert.deepEqual(names, [
      '20261130-100000-server-2.log',
      '20261130-100000-server.log',
    ])
    for (const name of names) {
      const lines = await readLogLines(path.join(temp.directory, name))
      assert.equal(lines.length, 1)
    }
  } finally {
    first.close()
    second.close()
  }
})

test('a full file starts a new stamped file', async () => {
  const temp = await createTempDataFile()
  const logger = createPinoLogger({
    service: 'pentix-server',
    logDirectory: temp.directory,
    fileName: 'server.log',
    clock: FIXED_LOG_CLOCK,
    maxFileBytes: 200,
  })

  try {
    for (let index = 0; index < 5; index += 1) {
      logger.info('HTTP request', { index, detail: 'x'.repeat(60) })
    }

    const names = await logFileNames(temp.directory, '-server.log')
    assert.ok(names.length > 1)
    for (const name of names) {
      assert.match(name, /^\d{8}-\d{6}-server(-\d+)?\.log$/)
      const lines = await readLogLines(path.join(temp.directory, name))
      assert.ok(lines.length > 0)
    }

    const lineCount = (
      await Promise.all(
        names.map((name) => readLogLines(path.join(temp.directory, name))),
      )
    ).reduce((total, lines) => total + lines.length, 0)
    assert.equal(lineCount, 5)
  } finally {
    logger.close()
  }
})

test('the count cap deletes the oldest server file', async () => {
  const temp = await createTempDataFile()
  await writeFile(path.join(temp.directory, '20260101-000000-server.log'), '')
  await writeFile(path.join(temp.directory, '20260102-000000-server.log'), '')
  await writeFile(path.join(temp.directory, '20260103-000000-server.log'), '')
  await writeFile(path.join(temp.directory, '20260101-000000-client.log'), '')

  const logger = createPinoLogger({
    service: 'pentix-server',
    logDirectory: temp.directory,
    fileName: 'server.log',
    clock: FIXED_LOG_CLOCK,
    maxFileCount: 2,
  })

  try {
    logger.info('one line')

    const names = await logFileNames(temp.directory, '-server.log')
    assert.equal(names.length, 2)
    assert.ok(!names.includes('20260101-000000-server.log'))
    assert.equal(
      (await logFileNames(temp.directory, '-client.log')).length,
      1,
    )
  } finally {
    logger.close()
  }
})

test('the logger creates a missing log folder', async () => {
  const temp = await createTempDataFile()
  const logDirectory = path.join(temp.directory, 'nested', 'logs')
  const logger = createPinoLogger({
    service: 'pentix-server',
    logDirectory,
    fileName: 'server.log',
    clock: FIXED_LOG_CLOCK,
  })

  try {
    logger.info('one line')

    const names = await logFileNames(logDirectory, '-server.log')
    assert.deepEqual(names, ['20261130-100000-server.log'])
  } finally {
    logger.close()
  }
})

test('the startup banner names the two URLs between rule lines', () => {
  const lines = startupBannerLines({
    url: 'http://127.0.0.1:3100',
    apiReferencePath: '/docs',
    apiDocumentPath: '/openapi.json',
  })

  assert.equal(lines.length, 5)
  assert.equal(lines[0], '='.repeat(72))
  assert.equal(lines[4], '='.repeat(72))
  assert.equal(lines[1], 'PentixServer listens on http://127.0.0.1:3100')
  assert.equal(
    lines[2],
    'API reference (Swagger UI): http://127.0.0.1:3100/docs',
  )
  assert.equal(
    lines[3],
    'OpenAPI document: http://127.0.0.1:3100/openapi.json',
  )
})

test('the startup banner drops a trailing slash of the listening URL', () => {
  const lines = startupBannerLines({
    url: 'http://[::1]:3100/',
    apiReferencePath: '/docs',
    apiDocumentPath: '/openapi.json',
  })

  assert.equal(
    lines[2],
    'API reference (Swagger UI): http://[::1]:3100/docs',
  )
})

test('a valid client log batch answers 202 and reaches the sink', async () => {
  const clientLogger = createMemoryLogger()
  await withServerContext(
    { clientLogger },
    async (handle) => {
      const response = await post(handle.url, apiPath('/client-logs'), {
        records: [
          {
            time: '2026-11-30T10:00:00.000Z',
            level: 'info',
            message: 'Game started',
            context: { level: 9 },
          },
        ],
      })
      const body = await response.json()

      assert.equal(response.status, 202)
      assert.deepEqual(body, { acceptedRecordCount: 1 })

      const [record] = clientLogger.records
      assert.equal(record.level, 'info')
      assert.equal(record.message, 'Game started')
      assert.equal(record.context.source, 'client')
      assert.equal(record.context.clientTime, '2026-11-30T10:00:00.000Z')
      assert.equal(record.context.level, 9)
    },
  )
})

test('a batch over the record cap answers 400 and writes nothing', async () => {
  const clientLogger = createMemoryLogger()
  await withServerHandle(() => startPentixServer({
    host: '127.0.0.1',
    port: 0,
    context: { clientLogger },
  }), async (handle) => {
    const records = Array.from({ length: 101 }, (_, index) => ({
      time: '2026-11-30T10:00:00.000Z',
      level: 'info',
      message: `line ${index}`,
    }))
      const response = await post(handle.url, apiPath('/client-logs'), { records })

      await assertRejection(response, 400)
      assert.equal(clientLogger.records.length, 0)
  })
})

test('an unknown client log level answers 400', async () => {
  const clientLogger = createMemoryLogger()
  await withServerContext(
    { clientLogger },
    async (handle) => {
      const response = await post(handle.url, apiPath('/client-logs'), {
        records: [
          {
            time: '2026-11-30T10:00:00.000Z',
            level: 'trace',
            message: 'line',
          },
        ],
      })
      const body = await response.json()

      assert.equal(response.status, 400)
      assert.match(body.message, /Log level/)
      assert.equal(clientLogger.records.length, 0)
    },
  )
})

test('a server without a client sink stays silent', async () => {
  await withServerHandle(() => startPentixServer({
    host: '127.0.0.1',
    port: 0,
  }), async (handle) => {
      const response = await post(handle.url, apiPath('/client-logs'), {
        records: [
          {
            time: '2026-11-30T10:00:00.000Z',
            level: 'info',
            message: 'line',
          },
        ],
      })

      assert.equal(response.status, 202)
  })
})

test('the server echoes a valid correlation id', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const response = await fetch(`${handle.url}${apiPath('/users')}`, {
      headers: { 'x-correlation-id': 'run-42' },
    })

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('x-correlation-id'), 'run-42')
  })
})

test('a request without the header receives one correlation id', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const response = await fetch(`${handle.url}${apiPath('/users')}`)
    const correlationId = response.headers.get('x-correlation-id')

    assert.equal(response.status, 200)
    assert.match(correlationId ?? '', /^[A-Za-z0-9._-]{1,64}$/u)
  })
})

test('a malformed correlation id is replaced and fails no request', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const response = await fetch(`${handle.url}${apiPath('/users')}`, {
      headers: { 'x-correlation-id': 'bad value!' },
    })

    assert.equal(response.status, 200)
    assert.notEqual(response.headers.get('x-correlation-id'), 'bad value!')
    assert.match(
      response.headers.get('x-correlation-id') ?? '',
      /^[A-Za-z0-9._-]{1,64}$/u,
    )
  })
})

test('a request record carries the echoed correlation id', async () => {
  const logger = createMemoryLogger()
  await withServerContext(
    { logger },
    async (handle) => {
      await fetch(`${handle.url}${apiPath('/users')}`, {
        headers: { 'x-correlation-id': 'run-42' },
      })

      const record = loggedRecords(logger, 'HTTP request').at(-1)
      assert.equal(record.context.correlationId, 'run-42')
    },
  )
})

test('a not-found answer carries the request correlation id', async () => {
  const logger = createMemoryLogger()
  await withServerContext(
    { logger },
    async (handle) => {
      const response = await fetch(`${handle.url}${apiPath('/missing')}`, {
        headers: { 'x-correlation-id': 'run-42' },
      })

      assert.equal(response.status, 404)
      assert.equal(response.headers.get('x-correlation-id'), 'run-42')

      const record = loggedRecords(logger, 'HTTP request').at(-1)
      assert.equal(record.level, 'warn')
      assert.equal(record.context.correlationId, 'run-42')
    },
  )
})

test('an unhandled error keeps the header and the record id', async () => {
  const logger = createMemoryLogger()
  const storage = createInMemoryStorage()
  const failingStorage = {
    ...storage,
    users: {
      ...storage.users,
      async create() {
        throw new Error('write failed')
      },
    },
  }
  await withServerContext(
    { storage: failingStorage, logger, demoEngines: [] },
    async (handle) => {
      const response = await fetch(`${handle.url}${apiPath('/users')}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-correlation-id': 'run-42',
        },
        body: JSON.stringify({ name: 'Ada' }),
      })

      assert.equal(response.status, 500)
      assert.equal(response.headers.get('x-correlation-id'), 'run-42')

      const [record] = loggedRecords(logger, 'Unhandled request error')
      assert.equal(record.context.correlationId, 'run-42')
    },
  )
})

test('a client batch writes the request correlation id into the sink', async () => {
  const clientLogger = createMemoryLogger()
  await withServerContext(
    { clientLogger },
    async (handle) => {
      const response = await fetch(`${handle.url}${apiPath('/client-logs')}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-correlation-id': 'run-42',
        },
        body: JSON.stringify({
          records: [
            {
              time: '2026-11-30T10:00:00.000Z',
              level: 'info',
              message: 'line',
              context: { correlationId: 'client-value' },
            },
          ],
        }),
      })

      assert.equal(response.status, 202)

      const [record] = clientLogger.records
      assert.equal(record.context.correlationId, 'run-42')
    },
  )
})

test('the document documents the client correlation header', async () => {
  await withServerHandle(() => startTestServer(), async (handle) => {
    const apiDocument = await fetchApiDocument(handle.url)
    const operation = apiDocument.paths[`${API_BASE_PATH}/client-logs`].post
    const header = operation.parameters.find(
      (parameter) => parameter.name === 'x-correlation-id',
    )

    assert.ok(header, 'the client log operation documents x-correlation-id')
    assert.equal(header.in, 'header')
    assert.notEqual(header.required, true)
    assert.match(apiDocument.info.description, /X-Correlation-ID/u)
  })
})

test('a successful request writes one info request record', async () => {
  const logger = createMemoryLogger()
  await withServerContext(
    { logger },
    async (handle) => {
      await createTestUser(handle)

      const requests = loggedRecords(logger, 'HTTP request')
      const record = requests.at(-1)
      assert.equal(record.level, 'info')
      assert.equal(record.context.method, 'POST')
      assert.equal(record.context.path, '/v1/users')
      assert.equal(record.context.statusCode, 201)
      assert.ok(record.context.durationMs >= 0)
    },
  )
})

test('a rejected request writes one warn request record', async () => {
  const logger = createMemoryLogger()
  await withServerContext(
    { logger },
    async (handle) => {
      const response = await fetch(
        `${handle.url}${apiPath('/users/not-a-uuid-v7-value')}`,
      )
      assert.equal(response.status, 400)

      const requests = loggedRecords(logger, 'HTTP request')
      const record = requests.at(-1)
      assert.equal(record.level, 'warn')
      assert.equal(record.context.statusCode, 400)
    },
  )
})

test('an unhandled error writes one error record and keeps the 500 answer', async () => {
  const logger = createMemoryLogger()
  const storage = createInMemoryStorage()
  const failingStorage = {
    ...storage,
    users: {
      ...storage.users,
      async create() {
        throw new Error('write failed')
      },
    },
  }
  await withServerContext(
    { storage: failingStorage, logger, demoEngines: [] },
    async (handle) => {
      const response = await post(handle.url, apiPath('/users'), { name: 'Ada' })
      const body = await response.json()

      assert.equal(response.status, 500)
      assert.equal(typeof body.message, 'string')

      const [record] = loggedRecords(logger, 'Unhandled request error')
      assert.equal(record.level, 'error')
      assert.equal(record.error.message, 'write failed')
      assert.equal(record.context.method, 'POST')
      assert.equal(record.context.path, '/v1/users')
    },
  )
})

test('the lifecycle load writes the working set counts', async () => {
  const storage = createInMemoryStorage()
  const first = new PentixGameLifecycle({
    createId: () => uuidv7(),
    storage,
    demoEngines: [],
  })
  await first.load()
  const user = await first.createUser('Ada')
  const game = await first.createGame('Game')
  await first.createSession(user.id, game.id)

  const logger = createMemoryLogger()
  const reloaded = new PentixGameLifecycle({
    createId: () => uuidv7(),
    storage,
    demoEngines: [],
    logger,
  })
  await reloaded.load()

  const [record] = loggedRecords(logger, 'PentixServer working set loaded')
  assert.equal(record.context.userCount, 1)
  assert.equal(record.context.gameCount, 1)
  assert.equal(record.context.sessionCount, 1)
})

test('a finished session writes one record with its score', async () => {
  const logger = createMemoryLogger()
  await withServerContext(
    { storage: createInMemoryStorage(), selectPieceId: () => 0, logger },
    async (handle) => {
      const account = await registerTestAccount(handle, 'Ada')
      const imported = SessionImportSchema.parse(
        await (
          await postAs(
            handle.url,
            apiPath('/session-imports'),
            buildFinishedImportBody(),
            account.token,
          )
        ).json(),
      )

      const [record] = loggedRecords(logger, 'Session finished')
      assert.ok(record, 'a finished session record')
      assert.equal(record.context.sessionId, imported.sessionId)
      assert.equal(record.context.userId, account.user.id)
      assert.equal(record.context.score, imported.score)
    },
  )
})

test('a failed demo run writes one error record', async () => {
  const logger = createMemoryLogger()
  const storage = createInMemoryStorage()
  const failingStorage = {
    ...storage,
    sessions: {
      ...storage.sessions,
      async saveResult() {
        throw new Error('session write failed')
      },
    },
  }
  let ids = 0
  const service = new DemoRunService(
    () => `demo-${ids++}`,
    demoRunOptions({
      storage: failingStorage,
      logger,
      engines: [stubDemoEngine('alpha', () => 'H')],
    }),
  )

  const run = service.startRun(1)
  await service.whenIdle()

  assert.equal(service.getRun(run.id).status, 'failed')
  assert.equal(loggedRecords(logger, 'Demo run started').length, 1)
  const [record] = loggedRecords(logger, 'Demo run failed')
  assert.equal(record.level, 'error')
  assert.equal(record.context.runId, run.id)
})

test('the SQLite store writes its open record', async () => {
  const temp = await createTempDataFile()
  const logger = createMemoryLogger()
  const storage = createSqliteStorage({ dataFile: temp.dataFile, logger })

  try {
    const [record] = loggedRecords(logger, 'SQLite storage opened')
    assert.equal(record.context.dataFile, path.resolve(temp.dataFile))
    assert.equal(record.context.schemaVersion, STORAGE_SCHEMA_VERSION)
  } finally {
    storage.close()
  }
})

