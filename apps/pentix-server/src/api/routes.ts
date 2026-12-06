/** OpenAPI route contracts and handlers for the PentixServer REST API. */
import { createRoute, type RouteHandler } from '@hono/zod-openapi'

import { versionedPath, type User } from '#pentix/core'
import type { PentixAppEnv } from '../app-env.js'
import type { AuthService } from '../auth.js'
import type { ClientLogService } from '../client-logs.js'
import {
  DEFAULT_DEMO_RUN_GAME_COUNT,
  type DemoRunService,
} from '../demo-runs.js'
import { buildGameHighScores } from '../game-high-scores.js'
import { buildGameReplay } from '../game-replays.js'
import { buildHighScoreDetail } from '../high-score-details.js'
import { buildReplayTarget } from '../replay-targets.js'
import type { HighScoreService } from '../high-scores.js'
import { HttpError, HttpStatus, notFoundFor } from '../http.js'
import { checkUuid } from '../request.js'
import type { PentixGameLifecycle } from '../server.js'
import type {
  SessionImportRequest,
  SessionImportResult,
} from '../session-imports.js'
import type { UserSettingsService } from '../user-settings.js'
import {
  toCompactGame,
  toCompactHighScore,
  toCompactSession,
} from './compact-views.js'
import { writeJson } from './responses.js'
import {
  errorResponse,
  jsonContent,
  UNSUPPORTED_MEDIA_TYPE_DESCRIPTION,
} from './route-parts.js'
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
  GameHighScoreListSchema,
  GameHighScoreParamsSchema,
  GameReplayParamsSchema,
  GameReplaySchema,
  HighScoreDetailParamsSchema,
  HighScoreDetailSchema,
  HighScoreListSchema,
  HighScoreQuerySchema,
  LoginRequestSchema,
  PentixGameSchema,
  PentixGameSessionSchema,
  RegisterRequestSchema,
  ReplayTargetParamsSchema,
  ReplayTargetSchema,
  SessionImportRequestSchema,
  SessionImportSchema,
  StartDemoRunRequestSchema,
  UpdateUserSettingsRequestSchema,
  UserListSchema,
  UserSchema,
  UserSettingsResponseSchema,
  idParams,
} from './schemas.js'

/** One finished-session import, as the route calls it. */
export type SessionImporter = (
  request: SessionImportRequest,
  user: User | undefined,
) => Promise<SessionImportResult>

/** The services that every handler reads. */
export interface PentixServices {
  readonly lifecycle: PentixGameLifecycle
  readonly demoRuns: DemoRunService
  readonly highScores: HighScoreService
  readonly clientLogs: ClientLogService
  readonly sessionImports: SessionImporter
  readonly auth: AuthService
  readonly userSettings: UserSettingsService
}

const createGameRoute = createRoute({
  method: 'post',
  path: versionedPath('/games'),
  tags: ['Games'],
  summary: 'Create a Pentix game',
  request: {
    body: {
      content: jsonContent(CreateGameRequestSchema),
      required: false,
    },
  },
  responses: {
    201: {
      description: 'The created game.',
      content: jsonContent(PentixGameSchema),
    },
    400: errorResponse(
      'The JSON body is malformed, oversized, or not a game request.',
    ),
    415: errorResponse(UNSUPPORTED_MEDIA_TYPE_DESCRIPTION),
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
      content: jsonContent(GameReplaySchema),
    },
    400: errorResponse('The game id or the session count is invalid.'),
    404: errorResponse('The stored game was not found.'),
  },
})

const createGameSessionRoute = createRoute({
  method: 'post',
  path: versionedPath('/game-sessions'),
  tags: ['Sessions'],
  summary: 'Start a game session for a retained user',
  request: {
    body: {
      content: jsonContent(CreateGameSessionRequestSchema),
    },
  },
  responses: {
    201: {
      description: 'The started session.',
      content: jsonContent(PentixGameSessionSchema),
    },
    400: errorResponse('The body, user id, or game id is invalid.'),
    404: errorResponse('The user or game was not found.'),
    415: errorResponse(UNSUPPORTED_MEDIA_TYPE_DESCRIPTION),
  },
})

const createUserRoute = createRoute({
  method: 'post',
  path: versionedPath('/users'),
  tags: ['Users'],
  summary: 'Create a user',
  request: {
    body: {
      content: jsonContent(CreateUserRequestSchema),
    },
  },
  responses: {
    201: {
      description: 'The created user.',
      content: jsonContent(UserSchema),
    },
    400: errorResponse('The body or name is invalid.'),
    409: errorResponse('A user with that name already exists.'),
    415: errorResponse(UNSUPPORTED_MEDIA_TYPE_DESCRIPTION),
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
      content: jsonContent(UserListSchema),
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
      content: jsonContent(UserSchema),
    },
    400: errorResponse('The id is not a UUIDv7 value.'),
    404: errorResponse('No retained user has that id.'),
  },
})

const getUserSettingsRoute = createRoute({
  method: 'get',
  path: versionedPath('/users/{id}/settings'),
  tags: ['Settings'],
  summary: 'Read the settings of one user',
  request: {
    headers: AuthHeadersSchema,
    params: idParams('User id'),
  },
  responses: {
    200: {
      description: 'The stored settings document of the user.',
      content: jsonContent(UserSettingsResponseSchema),
    },
    400: errorResponse('The id is not a UUIDv7 value.'),
    401: errorResponse('The bearer token is missing or invalid.'),
    403: errorResponse('The token names a different user.'),
  },
})

const replaceUserSettingsRoute = createRoute({
  method: 'put',
  path: versionedPath('/users/{id}/settings'),
  tags: ['Settings'],
  summary: 'Replace the settings of one user',
  request: {
    headers: AuthHeadersSchema,
    params: idParams('User id'),
    body: {
      content: jsonContent(UpdateUserSettingsRequestSchema),
    },
  },
  responses: {
    200: {
      description: 'The replaced settings document of the user.',
      content: jsonContent(UserSettingsResponseSchema),
    },
    400: errorResponse('The id or the settings document is invalid.'),
    401: errorResponse('The bearer token is missing or invalid.'),
    403: errorResponse('The token names a different user.'),
    415: errorResponse(UNSUPPORTED_MEDIA_TYPE_DESCRIPTION),
  },
})

const registerRoute = createRoute({
  method: 'post',
  path: versionedPath('/auth/register'),
  tags: ['Authentication'],
  summary: 'Create one user with a password and sign it in',
  request: {
    body: {
      content: jsonContent(RegisterRequestSchema),
    },
  },
  responses: {
    201: {
      description: 'The new user and its authentication session.',
      content: jsonContent(AuthSessionSchema),
    },
    400: errorResponse('The body or a field is invalid.'),
    409: errorResponse('A user with that name already exists.'),
    415: errorResponse(UNSUPPORTED_MEDIA_TYPE_DESCRIPTION),
  },
})

const loginRoute = createRoute({
  method: 'post',
  path: versionedPath('/auth/login'),
  tags: ['Authentication'],
  summary: 'Sign one user in with its name and password',
  request: {
    body: {
      content: jsonContent(LoginRequestSchema),
    },
  },
  responses: {
    200: {
      description: 'The authentication session.',
      content: jsonContent(AuthSessionSchema),
    },
    400: errorResponse('The body or a field is invalid.'),
    401: errorResponse('The name or the password is incorrect.'),
    415: errorResponse(UNSUPPORTED_MEDIA_TYPE_DESCRIPTION),
    429: errorResponse('The name holds too many recent failures.'),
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
    401: errorResponse('The bearer token is missing or invalid.'),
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
      content: jsonContent(AuthSessionInfoSchema),
    },
    401: errorResponse('The bearer token is missing or invalid.'),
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
      content: jsonContent(PentixGameSessionSchema),
    },
    400: errorResponse('The id is not a UUIDv7 value.'),
    404: errorResponse('The session was not found.'),
  },
})

const startDemoRunRoute = createRoute({
  method: 'post',
  path: versionedPath('/demo-runs'),
  tags: ['Demo runs'],
  summary: 'Start a background demo batch',
  request: {
    body: {
      content: jsonContent(StartDemoRunRequestSchema),
      required: false,
    },
  },
  responses: {
    202: {
      description: 'The queued run snapshot.',
      content: jsonContent(DemoRunSnapshotSchema),
    },
    400: errorResponse('The body or game count is invalid.'),
    415: errorResponse(UNSUPPORTED_MEDIA_TYPE_DESCRIPTION),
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
      content: jsonContent(DemoRunSnapshotSchema),
    },
    400: errorResponse('The id is not a UUIDv7 value.'),
    404: errorResponse('The run was not found or was evicted.'),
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
      content: jsonContent(HighScoreListSchema),
    },
    400: errorResponse('The type filter is missing or invalid.'),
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
      content: jsonContent(HighScoreDetailSchema),
    },
    400: errorResponse('The session id or the session count is invalid.'),
    404: errorResponse('The row or its stored session log was not found.'),
  },
})

const getGameHighScoresRoute = createRoute({
  method: 'get',
  path: versionedPath('/high-scores/{sessionId}/game'),
  tags: ['High scores'],
  summary: 'List the best finished sessions of one game, one row per user',
  request: {
    params: GameHighScoreParamsSchema,
    query: HighScoreQuerySchema,
  },
  responses: {
    200: {
      description:
        'The best finished sessions of the game, with one row per user.',
      content: jsonContent(GameHighScoreListSchema),
    },
    400: errorResponse('The session id or the type filter is invalid.'),
    404: errorResponse('The session, its log, or its game was not found.'),
  },
})

const getReplayTargetRoute = createRoute({
  method: 'get',
  path: versionedPath('/high-scores/{sessionId}/replay'),
  tags: ['High scores'],
  summary: 'Read the game of one stored row to replay it',
  request: { params: ReplayTargetParamsSchema },
  responses: {
    200: {
      description:
        'The compact game of the stored session, its piece sequence, and its opening level.',
      content: jsonContent(ReplayTargetSchema),
    },
    400: errorResponse('The session id is invalid.'),
    404: errorResponse('The session, its log, or its game was not found.'),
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
      content: jsonContent(SessionImportRequestSchema),
    },
  },
  responses: {
    200: {
      description:
        'The replay scored no higher than the stored result, so the store wrote no row.',
      content: jsonContent(SessionImportSchema),
    },
    201: {
      description: 'The stored session and its derived values.',
      content: jsonContent(SessionImportSchema),
    },
    400: errorResponse('The body or its piece ids are outside a rule.'),
    401: errorResponse('The bearer token is missing or invalid.'),
    403: errorResponse('The token names an AI user.'),
    404: errorResponse('The named game or demo engine was not found.'),
    409: errorResponse('The replay does not end the session.'),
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
      content: jsonContent(ClientLogBatchSchema),
    },
  },
  responses: {
    202: {
      description: 'The accepted batch.',
      content: jsonContent(ClientLogReceiptSchema),
    },
    400: errorResponse('The batch is malformed or outside a limit.'),
    415: errorResponse(UNSUPPORTED_MEDIA_TYPE_DESCRIPTION),
  },
})

/** Every API route, in registration order. The handler table pairs them. */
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
  getUserSettingsRoute,
  replaceUserSettingsRoute,
  nextPieceRoute,
  startDemoRunRoute,
  getDemoRunRoute,
  listHighScoresRoute,
  getHighScoreDetailRoute,
  getGameHighScoresRoute,
  getReplayTargetRoute,
  importFinishedSessionRoute,
  submitClientLogsRoute,
] as const

/** One route config of the server. */
type PentixRouteConfig = (typeof PENTIX_ROUTE_CONFIGS)[number]

/** The `METHOD /path` key of one route, as the server reports it. */
type PentixRouteKey = `${Uppercase<PentixRouteConfig['method']>} ${PentixRouteConfig['path']}`

/** One registered handler, as the application receives it. */
type PentixRouteHandler = RouteHandler<PentixRouteConfig, PentixAppEnv>

/** Builds the handler of one route over the services it reads. */
type PentixHandlerFactory = (services: PentixServices) => PentixRouteHandler

/** Returns the `METHOD /path` key of one route config. */
function routeKeyOf(route: PentixRouteConfig): PentixRouteKey {
  return `${route.method.toUpperCase()} ${route.path}` as PentixRouteKey
}

/** The documented `METHOD /path` keys, derived from the same configs the app registers. */
export function listPentixRouteKeys(): string[] {
  return PENTIX_ROUTE_CONFIGS.map((route) => routeKeyOf(route))
}

/**
 * Widens one typed handler to the handler-table type. The cast is the one place
 * where a per-route handler type meets the table, and every call keeps its own
 * route type, so a wrong status or body still fails the build.
 */
function asRouteHandler<R extends PentixRouteConfig>(
  handler: RouteHandler<R, PentixAppEnv>,
): PentixRouteHandler {
  return handler as PentixRouteHandler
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

/** Rejects a settings request whose token user is not the path user. */
function assertSettingsOwner(tokenUserId: string, pathUserId: string): void {
  if (tokenUserId !== pathUserId) {
    throw new HttpError(
      HttpStatus.forbidden403,
      'User settings belong to another user.',
    )
  }
}

/** One handler factory per route config. The map holds one entry per route. */
const ROUTE_HANDLERS = new Map<PentixRouteConfig, PentixHandlerFactory>([
  [createGameRoute, ({ lifecycle }) =>
    asRouteHandler<typeof createGameRoute>(async (c) => {
      const body = c.req.valid('json')
      return writeJson(
        c,
        HttpStatus.created201,
        toCompactGame(await lifecycle.createGame(body?.name ?? '')),
      )
    })],

  [getGameReplayRoute, ({ lifecycle, highScores }) =>
    asRouteHandler<typeof getGameReplayRoute>((c) => {
      const { gameId } = c.req.valid('param')
      const { bestSessionCount } = c.req.valid('query')
      const replay = buildGameReplay(
        lifecycle,
        highScores,
        gameId,
        bestSessionCount,
      )
      if (replay === undefined) {
        throw notFoundFor('PentixGame', gameId)
      }

      return writeJson(c, HttpStatus.ok200, replay)
    })],

  [createGameSessionRoute, ({ lifecycle }) =>
    asRouteHandler<typeof createGameSessionRoute>(async (c) => {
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
    })],

  [registerRoute, ({ auth }) =>
    asRouteHandler<typeof registerRoute>(async (c) => {
      const { name, password } = c.req.valid('json')
      return writeJson(
        c,
        HttpStatus.created201,
        await auth.register(name, password),
      )
    })],

  [loginRoute, ({ auth }) =>
    asRouteHandler<typeof loginRoute>(async (c) => {
      const { name, password } = c.req.valid('json')
      return writeJson(c, HttpStatus.ok200, await auth.login(name, password))
    })],

  [logoutRoute, ({ auth }) =>
    asRouteHandler<typeof logoutRoute>(async (c) => {
      await auth.logout(c.req.header('authorization'))

      return c.body(null, HttpStatus.noContent204)
    })],

  [getAuthSessionRoute, ({ auth }) =>
    asRouteHandler<typeof getAuthSessionRoute>(async (c) => {
      return writeJson(
        c,
        HttpStatus.ok200,
        await auth.readSession(c.req.header('authorization')),
      )
    })],

  [createUserRoute, ({ lifecycle }) =>
    asRouteHandler<typeof createUserRoute>(async (c) => {
      const { name } = c.req.valid('json')
      return writeJson(
        c,
        HttpStatus.created201,
        await lifecycle.createUser(name),
      )
    })],

  [listUsersRoute, ({ lifecycle }) =>
    asRouteHandler<typeof listUsersRoute>((c) => {
      return writeJson(c, HttpStatus.ok200, { users: lifecycle.listUsers() })
    })],

  [getUserRoute, ({ lifecycle }) =>
    asRouteHandler<typeof getUserRoute>((c) => {
      const { id } = c.req.valid('param')
      const user = lifecycle.getUser(id)
      if (user === undefined) {
        throw notFoundFor('User', id)
      }

      return writeJson(c, HttpStatus.ok200, user)
    })],

  [getUserSettingsRoute, ({ auth, userSettings }) =>
    asRouteHandler<typeof getUserSettingsRoute>(async (c) => {
      const { id } = c.req.valid('param')
      const authSession = await auth.resolve(c.req.header('authorization'))
      assertSettingsOwner(authSession.user.id, id)

      return writeJson(c, HttpStatus.ok200, {
        settings: await userSettings.read(id),
      })
    })],

  [replaceUserSettingsRoute, ({ auth, userSettings }) =>
    asRouteHandler<typeof replaceUserSettingsRoute>(async (c) => {
      const { id } = c.req.valid('param')
      const body = c.req.valid('json')
      const authSession = await auth.resolve(c.req.header('authorization'))
      assertSettingsOwner(authSession.user.id, id)

      return writeJson(c, HttpStatus.ok200, {
        settings: await userSettings.replace(id, body.settings),
      })
    })],

  [nextPieceRoute, ({ lifecycle }) =>
    asRouteHandler<typeof nextPieceRoute>(async (c) => {
      const { id } = c.req.valid('param')
      return writeJson(
        c,
        HttpStatus.ok200,
        toCompactSession(await lifecycle.advanceSession(id)),
      )
    })],

  [startDemoRunRoute, ({ demoRuns }) =>
    asRouteHandler<typeof startDemoRunRoute>((c) => {
      const body = c.req.valid('json')
      const gameCount = body?.gameCount ?? DEFAULT_DEMO_RUN_GAME_COUNT
      return writeJson(
        c,
        HttpStatus.accepted202,
        demoRuns.startRun(gameCount),
      )
    })],

  [getDemoRunRoute, ({ demoRuns }) =>
    asRouteHandler<typeof getDemoRunRoute>((c) => {
      const { id } = c.req.valid('param')
      const run = demoRuns.getRun(id)
      if (run === undefined) {
        throw notFoundFor('Demo run', id)
      }

      return writeJson(c, HttpStatus.ok200, run)
    })],

  [listHighScoresRoute, ({ highScores }) =>
    asRouteHandler<typeof listHighScoresRoute>((c) => {
      const { type } = c.req.valid('query')
      return writeJson(c, HttpStatus.ok200, {
        type,
        scores: highScores
          .list(type)
          .map((view) => toCompactHighScore(view)),
      })
    })],

  [getHighScoreDetailRoute, ({ lifecycle, highScores }) =>
    asRouteHandler<typeof getHighScoreDetailRoute>((c) => {
      const { sessionId } = c.req.valid('param')
      const { bestSessionCount } = c.req.valid('query')
      const detail = buildHighScoreDetail(
        lifecycle,
        highScores,
        sessionId,
        bestSessionCount,
      )
      if (detail === undefined) {
        throw notFoundFor('High score session', sessionId)
      }

      return writeJson(c, HttpStatus.ok200, detail)
    })],

  [getGameHighScoresRoute, ({ lifecycle, highScores }) =>
    asRouteHandler<typeof getGameHighScoresRoute>((c) => {
      const { sessionId } = c.req.valid('param')
      const { type } = c.req.valid('query')
      const list = buildGameHighScores(lifecycle, highScores, sessionId, type)
      if (list === undefined) {
        throw notFoundFor('High score session', sessionId)
      }

      return writeJson(c, HttpStatus.ok200, {
        gameId: list.gameId,
        type: list.type,
        scores: list.scores.map((row) => toCompactHighScore(row)),
      })
    })],

  [getReplayTargetRoute, ({ lifecycle }) =>
    asRouteHandler<typeof getReplayTargetRoute>((c) => {
      const { sessionId } = c.req.valid('param')
      const target = buildReplayTarget(lifecycle, sessionId)
      if (target === undefined) {
        throw notFoundFor('High score session', sessionId)
      }

      return writeJson(c, HttpStatus.ok200, target)
    })],

  [importFinishedSessionRoute, ({ auth, sessionImports }) =>
    asRouteHandler<typeof importFinishedSessionRoute>(async (c) => {
      const body = c.req.valid('json')
      // A demo body names its engine, so its player is the AI user of that engine
      // and the request needs no token. Any other body takes the token user.
      const user =
        body.engineId === undefined
          ? (await auth.resolveHuman(c.req.header('authorization'))).user
          : undefined
      const result = await sessionImports(body, user)

      return writeJson(
        c,
        result.stored ? HttpStatus.created201 : HttpStatus.ok200,
        result,
      )
    })],

  [submitClientLogsRoute, ({ clientLogs }) =>
    asRouteHandler<typeof submitClientLogsRoute>((c) => {
      const { records } = c.req.valid('json')
      return writeJson(c, HttpStatus.accepted202, {
        acceptedRecordCount: clientLogs.write(records, c.get('correlationId')),
      })
    })],
])

/**
 * Pairs every route config with the handler of its key. The order comes from
 * `PENTIX_ROUTE_CONFIGS`, so one table holds both the routes and their handlers.
 */
export function buildPentixRoutes(services: PentixServices) {
  return PENTIX_ROUTE_CONFIGS.map((route) => {
    const factory = ROUTE_HANDLERS.get(route)
    if (factory === undefined) {
      throw new Error(`No handler is registered for ${routeKeyOf(route)}.`)
    }

    return { route, handler: factory(services) }
  })
}

