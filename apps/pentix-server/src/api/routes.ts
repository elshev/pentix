/** OpenAPI route contracts and handlers for the PentixServer REST API. */
import { createRoute, type RouteHandler } from '@hono/zod-openapi'

import type { User } from '../../../../packages/pentix-core/dist/index.js'
import type { AuthService } from '../auth.js'
import { HttpError, HttpStatus } from '../http.js'
import { checkUuid } from '../request.js'
import type { ClientLogService } from '../client-logs.js'
import type { PentixAppEnv } from '../app-env.js'
import { DEFAULT_DEMO_RUN_GAME_COUNT, type DemoRunService } from '../demo-runs.js'
import { buildGameReplay } from '../game-replays.js'
import { buildHighScoreDetail } from '../high-score-details.js'
import type { HighScoreService } from '../high-scores.js'
import type {
  SessionImportRequest,
  SessionImportResult,
} from '../session-imports.js'
import type { PentixGameLifecycle } from '../server.js'
import { writeJson } from './responses.js'
import {
  toCompactGame,
  toCompactHighScore,
  toCompactSession,
} from './compact-views.js'
import {
  AuthHeadersSchema,
  AuthSessionInfoSchema,
  AuthSessionSchema,
  BestSessionCountQuerySchema,
  ClientLogBatchSchema,
  ClientLogHeadersSchema,
  ClientLogReceiptSchema,
  CreateGameRequestSchema,
  CreateGameSessionRequestSchema,
  CreateUserRequestSchema,
  DemoRunSnapshotSchema,
  ErrorResponseSchema,
  GameReplayParamsSchema,
  GameReplaySchema,
  HighScoreDetailParamsSchema,
  HighScoreDetailSchema,
  HighScoreListSchema,
  HighScoreQuerySchema,
  LoginRequestSchema,
  MoveRequestSchema,
  PentixGameSchema,
  PentixGameSessionSchema,
  RegisterRequestSchema,
  RotateRequestSchema,
  SessionImportRequestSchema,
  SessionImportSchema,
  StartDemoRunRequestSchema,
  UserListSchema,
  UserSchema,
  idParams,
} from './schemas.js'
import { versionedPath } from './version.js'

/** One finished-session import, as the route calls it. */
export type SessionImporter = (
  request: SessionImportRequest,
  user: User,
) => Promise<SessionImportResult>

const createGameRoute = createRoute({
  method: 'post',
  path: versionedPath('/games'),
  tags: ['Games'],
  summary: 'Create a Pentix game',
  request: {
    body: {
      content: { 'application/json': { schema: CreateGameRequestSchema } },
      required: false,
    },
  },
  responses: {
    201: {
      description: 'The created game.',
      content: { 'application/json': { schema: PentixGameSchema } },
    },
    400: {
      description: 'The JSON body is malformed, oversized, or not a game request.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    415: {
      description: 'A body was sent without a JSON content type.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const getGameReplayRoute = createRoute({
  method: 'get',
  path: versionedPath('/games/{gameId}/replays'),
  tags: ['Games'],
  summary: 'Read one stored game with the action logs of its best sessions',
  request: {
    params: GameReplayParamsSchema,
    query: BestSessionCountQuerySchema,
  },
  responses: {
    200: {
      description: 'The stored game and its best finished sessions.',
      content: { 'application/json': { schema: GameReplaySchema } },
    },
    400: {
      description: 'The game id or the session count is invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'The stored game was not found.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const createGameSessionRoute = createRoute({
  method: 'post',
  path: versionedPath('/game-sessions'),
  tags: ['Sessions'],
  summary: 'Start a game session for a retained user',
  request: {
    body: {
      content: { 'application/json': { schema: CreateGameSessionRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'The started session.',
      content: { 'application/json': { schema: PentixGameSessionSchema } },
    },
    400: {
      description: 'The body, user id, or game id is invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'The user or game was not found.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    415: {
      description: 'A body was sent without a JSON content type.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const createUserRoute = createRoute({
  method: 'post',
  path: versionedPath('/users'),
  tags: ['Users'],
  summary: 'Create a user',
  request: {
    body: {
      content: { 'application/json': { schema: CreateUserRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'The created user.',
      content: { 'application/json': { schema: UserSchema } },
    },
    400: {
      description: 'The body or name is invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    409: {
      description: 'A user with that name already exists.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    415: {
      description: 'A body was sent without a JSON content type.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const listUsersRoute = createRoute({
  method: 'get',
  path: versionedPath('/users'),
  tags: ['Users'],
  summary: 'List retained users',
  responses: {
    200: {
      description: 'Every retained user.',
      content: { 'application/json': { schema: UserListSchema } },
    },
  },
})

const getUserRoute = createRoute({
  method: 'get',
  path: versionedPath('/users/{id}'),
  tags: ['Users'],
  summary: 'Fetch one retained user',
  request: { params: idParams('User id') },
  responses: {
    200: {
      description: 'The user.',
      content: { 'application/json': { schema: UserSchema } },
    },
    400: {
      description: 'The id is not a UUIDv7 value.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'No retained user has that id.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const registerRoute = createRoute({
  method: 'post',
  path: versionedPath('/auth/register'),
  tags: ['Authentication'],
  summary: 'Create one user with a password and sign it in',
  request: {
    body: {
      content: { 'application/json': { schema: RegisterRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'The new user and its authentication session.',
      content: { 'application/json': { schema: AuthSessionSchema } },
    },
    400: {
      description: 'The body or a field is invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    409: {
      description: 'A user with that name already exists.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    415: {
      description: 'A body was sent without a JSON content type.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const loginRoute = createRoute({
  method: 'post',
  path: versionedPath('/auth/login'),
  tags: ['Authentication'],
  summary: 'Sign one user in with its name and password',
  request: {
    body: {
      content: { 'application/json': { schema: LoginRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The authentication session.',
      content: { 'application/json': { schema: AuthSessionSchema } },
    },
    400: {
      description: 'The body or a field is invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    401: {
      description: 'The name or the password is incorrect.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    415: {
      description: 'A body was sent without a JSON content type.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    429: {
      description: 'The name holds too many recent failures.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const logoutRoute = createRoute({
  method: 'post',
  path: versionedPath('/auth/logout'),
  tags: ['Authentication'],
  summary: 'Revoke the authentication session of the request',
  request: { headers: AuthHeadersSchema },
  responses: {
    204: { description: 'The session is gone.' },
    401: {
      description: 'The bearer token is missing or invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const getAuthSessionRoute = createRoute({
  method: 'get',
  path: versionedPath('/auth/session'),
  tags: ['Authentication'],
  summary: 'Read the user and expiry of the request token',
  request: { headers: AuthHeadersSchema },
  responses: {
    200: {
      description: 'The user and the expiry of the session.',
      content: { 'application/json': { schema: AuthSessionInfoSchema } },
    },
    401: {
      description: 'The bearer token is missing or invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const nextPieceRoute = createRoute({
  method: 'post',
  path: versionedPath('/game-sessions/{id}/next-piece'),
  tags: ['Gameplay'],
  summary: 'Promote the preview to the active piece',
  request: { params: idParams('Game session id') },
  responses: {
    200: {
      description: 'The updated session.',
      content: { 'application/json': { schema: PentixGameSessionSchema } },
    },
    400: {
      description: 'The id is not a UUIDv7 value.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'The session was not found.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const moveRoute = createRoute({
  method: 'post',
  path: versionedPath('/game-sessions/{id}/move'),
  tags: ['Gameplay'],
  summary: 'Shift the active piece one column',
  request: {
    params: idParams('Game session id'),
    body: {
      content: { 'application/json': { schema: MoveRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The updated session.',
      content: { 'application/json': { schema: PentixGameSessionSchema } },
    },
    400: {
      description: 'The id or direction is invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'The session was not found.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    415: {
      description: 'A body was sent without a JSON content type.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const rotateRoute = createRoute({
  method: 'post',
  path: versionedPath('/game-sessions/{id}/rotate'),
  tags: ['Gameplay'],
  summary: 'Rotate the active piece',
  request: {
    params: idParams('Game session id'),
    body: {
      content: { 'application/json': { schema: RotateRequestSchema } },
    },
  },
  responses: {
    200: {
      description: 'The updated session.',
      content: { 'application/json': { schema: PentixGameSessionSchema } },
    },
    400: {
      description: 'The id or direction is invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'The session was not found.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    415: {
      description: 'A body was sent without a JSON content type.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const tickRoute = createRoute({
  method: 'post',
  path: versionedPath('/game-sessions/{id}/tick'),
  tags: ['Gameplay'],
  summary: 'Step gravity once',
  request: { params: idParams('Game session id') },
  responses: {
    200: {
      description: 'The updated session.',
      content: { 'application/json': { schema: PentixGameSessionSchema } },
    },
    400: {
      description: 'The id is not a UUIDv7 value.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'The session was not found.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const dropRoute = createRoute({
  method: 'post',
  path: versionedPath('/game-sessions/{id}/drop'),
  tags: ['Gameplay'],
  summary: 'Hard-drop the active piece',
  request: { params: idParams('Game session id') },
  responses: {
    200: {
      description: 'The updated session.',
      content: { 'application/json': { schema: PentixGameSessionSchema } },
    },
    400: {
      description: 'The id is not a UUIDv7 value.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'The session was not found.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const startDemoRunRoute = createRoute({
  method: 'post',
  path: versionedPath('/demo-runs'),
  tags: ['Demo runs'],
  summary: 'Start a background demo batch',
  request: {
    body: {
      content: { 'application/json': { schema: StartDemoRunRequestSchema } },
      required: false,
    },
  },
  responses: {
    202: {
      description: 'The queued run snapshot.',
      content: { 'application/json': { schema: DemoRunSnapshotSchema } },
    },
    400: {
      description: 'The body or game count is invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    415: {
      description: 'A body was sent without a JSON content type.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const getDemoRunRoute = createRoute({
  method: 'get',
  path: versionedPath('/demo-runs/{id}'),
  tags: ['Demo runs'],
  summary: 'Read a demo run',
  request: { params: idParams('Demo run id') },
  responses: {
    200: {
      description: 'The run snapshot.',
      content: { 'application/json': { schema: DemoRunSnapshotSchema } },
    },
    400: {
      description: 'The id is not a UUIDv7 value.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'The run was not found or was evicted.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const listHighScoresRoute = createRoute({
  method: 'get',
  path: versionedPath('/high-scores'),
  tags: ['High scores'],
  summary: 'List the best finished sessions for one user type or for both',
  request: { query: HighScoreQuerySchema },
  responses: {
    200: {
      description:
        'The high-score table of the requested user type, or both tables in one order.',
      content: { 'application/json': { schema: HighScoreListSchema } },
    },
    400: {
      description: 'The type filter is missing or invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const getHighScoreDetailRoute = createRoute({
  method: 'get',
  path: versionedPath('/high-scores/{sessionId}'),
  tags: ['High scores'],
  summary: 'Read one high-score row with its statistics and best sessions',
  request: {
    params: HighScoreDetailParamsSchema,
    query: BestSessionCountQuerySchema,
  },
  responses: {
    200: {
      description:
        'The row, its statistics, and the score statistics of its best sessions.',
      content: { 'application/json': { schema: HighScoreDetailSchema } },
    },
    400: {
      description: 'The session id or the session count is invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    404: {
      description: 'The row or its stored session log was not found.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const importFinishedSessionRoute = createRoute({
  method: 'post',
  path: versionedPath('/session-imports'),
  tags: ['Sessions'],
  summary: 'Store one finished browser session and its score',
  request: {
    headers: AuthHeadersSchema,
    body: {
      content: { 'application/json': { schema: SessionImportRequestSchema } },
    },
  },
  responses: {
    201: {
      description: 'The stored session and its derived values.',
      content: { 'application/json': { schema: SessionImportSchema } },
    },
    400: {
      description: 'The body or its piece ids are outside a rule.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    401: {
      description: 'The bearer token is missing or invalid.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    403: {
      description: 'The token names an AI user.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    409: {
      description: 'The replay does not end the session.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

const submitClientLogsRoute = createRoute({
  method: 'post',
  path: versionedPath('/client-logs'),
  tags: ['Logs'],
  summary: 'Write one batch of browser log records',
  request: {
    headers: ClientLogHeadersSchema,
    body: {
      content: { 'application/json': { schema: ClientLogBatchSchema } },
    },
  },
  responses: {
    202: {
      description: 'The accepted batch.',
      content: { 'application/json': { schema: ClientLogReceiptSchema } },
    },
    400: {
      description: 'The batch is malformed or outside a limit.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
    415: {
      description: 'A body was sent without a JSON content type.',
      content: { 'application/json': { schema: ErrorResponseSchema } },
    },
  },
})

/** Every API route, in registration order. The table below pairs them with handlers. */
export const PENTIX_ROUTE_CONFIGS = [
  createGameRoute,
  getGameReplayRoute,
  createGameSessionRoute,
  registerRoute,
  loginRoute,
  logoutRoute,
  getAuthSessionRoute,
  createUserRoute,
  listUsersRoute,
  getUserRoute,
  nextPieceRoute,
  moveRoute,
  rotateRoute,
  tickRoute,
  dropRoute,
  startDemoRunRoute,
  getDemoRunRoute,
  listHighScoresRoute,
  getHighScoreDetailRoute,
  importFinishedSessionRoute,
  submitClientLogsRoute,
] as const

/** The documented `METHOD /path` keys, derived from the same configs the app registers. */
export function listPentixRouteKeys(): string[] {
  return PENTIX_ROUTE_CONFIGS.map(
    (route) => `${route.method.toUpperCase()} ${route.path}`,
  )
}

function readGameId(gameId: string | null | undefined): string | undefined {
  if (gameId === undefined || gameId === null) {
    return undefined
  }

  const trimmed = gameId.trim()
  if (trimmed.length === 0) {
    return undefined
  }

  checkUuid(trimmed, 'Game session gameId')
  return trimmed
}

/**
 * Pairs every route config with a handler that closes over the server services.
 * Handlers read validated input, so the schemas in `schemas.ts` own parsing.
 */
export function buildPentixRoutes(
  lifecycle: PentixGameLifecycle,
  demoRuns: DemoRunService,
  highScores: HighScoreService,
  clientLogs: ClientLogService,
  sessionImports: SessionImporter,
  auth: AuthService,
) {
  const createGame: RouteHandler<typeof createGameRoute> = async (c) => {
    const body = c.req.valid('json')
    return writeJson(
      c,
      HttpStatus.created201,
      toCompactGame(await lifecycle.createGame(body?.name ?? '')),
    )
  }

  const getGameReplay: RouteHandler<typeof getGameReplayRoute> = (c) => {
    const { gameId } = c.req.valid('param')
    const { bestSessionCount } = c.req.valid('query')
    const replay = buildGameReplay(
      lifecycle,
      highScores,
      gameId,
      bestSessionCount,
    )
    if (replay === undefined) {
      throw new HttpError(
        HttpStatus.notFound404,
        `PentixGame ${gameId} was not found.`,
      )
    }

    return writeJson(c, HttpStatus.ok200, replay)
  }

  const createGameSession: RouteHandler<typeof createGameSessionRoute> = async (c) => {
    const body = c.req.valid('json')
    const userId = body.userId
    checkUuid(userId, 'Game session userId')
    return writeJson(
      c,
      HttpStatus.created201,
      toCompactSession(
        await lifecycle.createSession(userId, readGameId(body.gameId)),
      ),
    )
  }

  const createUser: RouteHandler<typeof createUserRoute> = async (c) => {
    const { name } = c.req.valid('json')
    return writeJson(c, HttpStatus.created201, await lifecycle.createUser(name))
  }

  const register: RouteHandler<typeof registerRoute> = async (c) => {
    const { name, password } = c.req.valid('json')
    return writeJson(c, HttpStatus.created201, await auth.register(name, password))
  }

  const login: RouteHandler<typeof loginRoute> = async (c) => {
    const { name, password } = c.req.valid('json')
    return writeJson(c, HttpStatus.ok200, await auth.login(name, password))
  }

  const logout: RouteHandler<typeof logoutRoute> = async (c) => {
    await auth.logout(c.req.header('authorization'))

    return c.body(null, HttpStatus.noContent204)
  }

  const getAuthSession: RouteHandler<typeof getAuthSessionRoute> = async (c) => {
    return writeJson(
      c,
      HttpStatus.ok200,
      await auth.readSession(c.req.header('authorization')),
    )
  }

  const listUsers: RouteHandler<typeof listUsersRoute> = (c) => {
    return writeJson(c, HttpStatus.ok200, { users: lifecycle.listUsers() })
  }

  const getUser: RouteHandler<typeof getUserRoute> = (c) => {
    const { id } = c.req.valid('param')
    const user = lifecycle.getUser(id)
    if (user === undefined) {
      throw new HttpError(HttpStatus.notFound404, `User ${id} was not found.`)
    }

    return writeJson(c, HttpStatus.ok200, user)
  }

  const nextPiece: RouteHandler<typeof nextPieceRoute> = async (c) => {
    const { id } = c.req.valid('param')
    return writeJson(
      c,
      HttpStatus.ok200,
      toCompactSession(await lifecycle.advanceSession(id)),
    )
  }

  const move: RouteHandler<typeof moveRoute> = async (c) => {
    const { id } = c.req.valid('param')
    const { direction } = c.req.valid('json')
    return writeJson(
      c,
      HttpStatus.ok200,
      toCompactSession(await lifecycle.move(id, direction)),
    )
  }

  const rotate: RouteHandler<typeof rotateRoute> = async (c) => {
    const { id } = c.req.valid('param')
    const { direction } = c.req.valid('json')
    return writeJson(
      c,
      HttpStatus.ok200,
      toCompactSession(await lifecycle.rotate(id, direction)),
    )
  }

  const tick: RouteHandler<typeof tickRoute> = async (c) => {
    const { id } = c.req.valid('param')
    return writeJson(
      c,
      HttpStatus.ok200,
      toCompactSession(await lifecycle.tick(id)),
    )
  }

  const drop: RouteHandler<typeof dropRoute> = async (c) => {
    const { id } = c.req.valid('param')
    return writeJson(
      c,
      HttpStatus.ok200,
      toCompactSession(await lifecycle.drop(id)),
    )
  }

  const startDemoRun: RouteHandler<typeof startDemoRunRoute> = (c) => {
    const body = c.req.valid('json')
    const gameCount = body?.gameCount ?? DEFAULT_DEMO_RUN_GAME_COUNT
    return writeJson(
      c,
      HttpStatus.accepted202,
      demoRuns.startRun(gameCount),
    )
  }

  const getDemoRun: RouteHandler<typeof getDemoRunRoute> = (c) => {
    const { id } = c.req.valid('param')
    const run = demoRuns.getRun(id)
    if (run === undefined) {
      throw new HttpError(
        HttpStatus.notFound404,
        `Demo run ${id} was not found.`,
      )
    }

    return writeJson(c, HttpStatus.ok200, run)
  }

  const listHighScores: RouteHandler<typeof listHighScoresRoute> = (c) => {
    const { type } = c.req.valid('query')
    return writeJson(c, HttpStatus.ok200, {
      type,
      scores: highScores.list(type).map((view) => toCompactHighScore(view)),
    })
  }

  const getHighScoreDetail: RouteHandler<
    typeof getHighScoreDetailRoute
  > = (c) => {
    const { sessionId } = c.req.valid('param')
    const { bestSessionCount } = c.req.valid('query')
    const detail = buildHighScoreDetail(
      lifecycle,
      highScores,
      sessionId,
      bestSessionCount,
    )
    if (detail === undefined) {
      throw new HttpError(
        HttpStatus.notFound404,
        `High score session ${sessionId} was not found.`,
      )
    }

    return writeJson(c, HttpStatus.ok200, detail)
  }

  const submitClientLogs: RouteHandler<
    typeof submitClientLogsRoute,
    PentixAppEnv
  > = (c) => {
    const { records } = c.req.valid('json')
    return writeJson(c, HttpStatus.accepted202, {
      acceptedRecordCount: clientLogs.write(records, c.get('correlationId')),
    })
  }

  const importFinishedSession: RouteHandler<
    typeof importFinishedSessionRoute
  > = async (c) => {
    const session = await auth.resolveHuman(c.req.header('authorization'))

    return writeJson(
      c,
      HttpStatus.created201,
      await sessionImports(c.req.valid('json'), session.user),
    )
  }

  return [
    { route: createGameRoute, handler: createGame },
    { route: getGameReplayRoute, handler: getGameReplay },
    { route: createGameSessionRoute, handler: createGameSession },
    { route: registerRoute, handler: register },
    { route: loginRoute, handler: login },
    { route: logoutRoute, handler: logout },
    { route: getAuthSessionRoute, handler: getAuthSession },
    { route: createUserRoute, handler: createUser },
    { route: listUsersRoute, handler: listUsers },
    { route: getUserRoute, handler: getUser },
    { route: nextPieceRoute, handler: nextPiece },
    { route: moveRoute, handler: move },
    { route: rotateRoute, handler: rotate },
    { route: tickRoute, handler: tick },
    { route: dropRoute, handler: drop },
    { route: startDemoRunRoute, handler: startDemoRun },
    { route: getDemoRunRoute, handler: getDemoRun },
    { route: listHighScoresRoute, handler: listHighScores },
    { route: getHighScoreDetailRoute, handler: getHighScoreDetail },
    { route: importFinishedSessionRoute, handler: importFinishedSession },
    { route: submitClientLogsRoute, handler: submitClientLogs },
  ] as const
}
