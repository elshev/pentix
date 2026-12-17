/** Zod schemas shared by the server routes and the generated OpenAPI document. */
import { z } from '@hono/zod-openapi'

import {
  CORRELATION_ID_HEADER,
  CORRELATION_ID_MAX_LENGTH,
  GAME_HIGH_SCORE_ROW_COUNT,
  LOG_LEVELS,
  MAX_GAME_LEVEL,
  MAX_SELECTED_DEMO_ENGINE_COUNT,
  MIN_GAME_LEVEL,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PIECE_CATALOG,
  USER_NAME_MAX_LENGTH,
  USER_TYPES,
  UTC_DATE_PATTERN,
  isSelectableDemoEngineId,
  type ActivePieceState,
  type BoardCell,
  type BoardSnapshot,
  type GameSessionActionCounts,
  type GameSessionStatistics,
  type GameSessionStatus,
  type PieceKey,
  type User,
  type UserSettings,
  type UserSettingsSnapshot,
} from '#pentix/core'
import {
  CLIENT_LOG_MAX_CONTEXT_KEY_COUNT,
  CLIENT_LOG_MAX_CONTEXT_VALUE_LENGTH,
  CLIENT_LOG_MAX_ERROR_TEXT_LENGTH,
  CLIENT_LOG_MAX_MESSAGE_LENGTH,
  CLIENT_LOG_MAX_RECORD_COUNT,
  CLIENT_LOG_MAX_STACK_LENGTH,
} from '../client-logs.js'
import type {
  DemoRunEngineStanding,
  DemoRunGameResult,
  DemoRunGameStanding,
  DemoRunSnapshot,
} from '../demo-runs.js'
import {
  DEFAULT_BEST_SESSION_COUNT,
  MAX_BEST_SESSION_COUNT,
  type BestSessionSummary,
  type ReplaySession,
} from '../best-sessions.js'
import type { GameReplay, GameReplayGameView } from '../game-replays.js'
import type { ReplayTarget } from '../replay-targets.js'
import type {
  HighScoreDetail,
  HighScoreDetailStatistics,
} from '../high-score-details.js'
import { UUID_V7_PATTERN } from '../request.js'

const UUID_V7_EXAMPLE = '018f0f3a-4a3f-7000-8000-000000000000'

const DEMO_ENGINE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const PIECE_KEYS = PIECE_CATALOG.map((piece) => piece.key) as [
  PieceKey,
  ...PieceKey[],
]

/** The standard base64 alphabet with up to two trailing padding characters. */
const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/u

/** A UUIDv7 string, documented with its pattern and an example. */
export const UuidV7Schema = z
  .string()
  .regex(UUID_V7_PATTERN, 'Value must be a UUIDv7 value.')
  .openapi({ example: UUID_V7_EXAMPLE })

/** One non-negative integer count, such as a score or a line count. */
export const NonNegativeCountSchema = z.number().int().nonnegative()

/** One non-empty text value, such as a user name or an engine name. */
const NameTextSchema = z.string().min(1)

/** A demo engine id, such as `delphi5`. */
const EngineIdSchema = z
  .string()
  .regex(DEMO_ENGINE_ID_PATTERN, 'Value must be a demo engine id.')

/** One base64 encoded byte string, labelled by the field that carries it. */
function base64TextSchema(label: string) {
  return z.string().regex(BASE64_PATTERN, `${label} must be a base64 string.`)
}

/** The body message of a request that must carry a JSON object. */
function jsonObjectBodyMessage(label: string): string {
  return `${label} request body must be a JSON object.`
}

/** One UUIDv7 path parameter, named and labelled by its entity. */
export function uuidPathParam(name: string, label: string) {
  return z.object({
    [name]: z
      .string()
      .regex(UUID_V7_PATTERN, `${label} must be a UUIDv7 value.`)
      .openapi({
        param: { name, in: 'path' },
        example: UUID_V7_EXAMPLE,
      }),
  })
}

/** A path parameter that must be a UUIDv7 value, named `id`. */
export function idParams(label: string) {
  return uuidPathParam('id', label)
}

/** The `{ message }` envelope every rejection uses. */
export const ErrorResponseSchema = z
  .object({ message: z.string() })
  .openapi('ErrorResponse')

export const PieceKeySchema = z.enum(PIECE_KEYS).openapi('PieceKey')

export const RotationAngleSchema = z
  .union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)])
  .openapi('RotationAngle')

export const BoardCellSchema = z
  .object({
    row: z.number().int(),
    column: z.number().int(),
    isOccupied: z.boolean(),
    pieceKey: PieceKeySchema.optional(),
  })
  .openapi('BoardCell') satisfies z.ZodType<BoardCell>

export const BoardSnapshotSchema = z
  .object({
    width: z.number().int(),
    height: z.number().int(),
    rows: z
      .array(z.array(BoardCellSchema).readonly())
      .readonly(),
  })
  .openapi('BoardSnapshot') satisfies z.ZodType<BoardSnapshot>

export const UserTypeSchema = z.enum(USER_TYPES).openapi('UserType')

const HIGH_SCORE_TYPE_MESSAGE = 'High score type must be one of: ai, both, human.'

/** The requested table set of one high-score list read. */
export const HighScoreListTypeSchema = z
  .enum(['ai', 'both', 'human'])
  .openapi('HighScoreListType')

export const HighScoreQuerySchema = z
  .object({
    type: z
      .enum(['ai', 'both', 'human'], { error: HIGH_SCORE_TYPE_MESSAGE })
      .openapi({
        param: {
          name: 'type',
          in: 'query',
          required: true,
          description:
            'The user type of the requested high-score table, or both.',
        },
      }),
  })
  .openapi('HighScoreQuery')

/**
 * A compact achievement date: base64 of the six big-endian bytes of a Unix
 * millisecond count. The value holds eight characters.
 */
const TimestampSchema = z
  .string()
  .regex(BASE64_PATTERN, 'Achievement date must be a base64 timestamp.')
  .openapi({ example: 'AaImv0kA' })
  .describe(
    'Base64 of the six big-endian bytes of the Unix millisecond count.',
  )

/**
 * A UTC date string: `YYYY-MM-DDTHH:mm:ss.sssZ`, the only date form that the
 * store and the API carry.
 */
const UtcDateSchema = z
  .string()
  .regex(UTC_DATE_PATTERN, 'Achievement date must be a UTC date string.')
  .openapi({ example: '2026-11-29T10:00:00.000Z' })
  .describe('A UTC date string in the form YYYY-MM-DDTHH:mm:ss.sssZ.')

/** One compact high-score entry: five positions, in a fixed order. */
export const HighScoreEntrySchema = z
  .tuple([
    UuidV7Schema,
    NameTextSchema,
    NonNegativeCountSchema,
    TimestampSchema,
    UserTypeSchema,
  ])
  .openapi('HighScoreEntry')
  .describe(
    'Five positions: session id, name, score, achievement date, and user type.',
  )

export const HighScoreListSchema = z
  .object({
    type: HighScoreListTypeSchema,
    scores: z.array(HighScoreEntrySchema).readonly(),
  })
  .openapi('HighScoreList')

/** The path parameter of one game high-score read. */
export const GameHighScoreParamsSchema = uuidPathParam(
  'sessionId',
  'Session id',
).openapi('GameHighScoreParams')

export const GameHighScoreListSchema = z
  .object({
    gameId: UuidV7Schema,
    type: HighScoreListTypeSchema,
    scores: z
      .array(HighScoreEntrySchema)
      .max(GAME_HIGH_SCORE_ROW_COUNT)
      .readonly(),
  })
  .openapi('GameHighScoreList')

/** The recorded action codes of one played piece, without a soft-drop code. */
const IMPORTED_SESSION_ACTION_PATTERN = /^[TLRCAH]+$/u

/** The most pieces one import may carry, so one id covers the next piece. */
const MAX_IMPORTED_PIECE_COUNT = 399

/** One finished browser session as the import accepts it. */
export const SessionImportRequestSchema = z
  .object({
    gameId: UuidV7Schema.optional()
      .describe('The stored game that this finished session replays.')
      .openapi({ example: UUID_V7_EXAMPLE }),
    engineId: EngineIdSchema.optional()
      .describe('The demo engine that played this finished session.')
      .openapi({ example: 'delphi5' }),
    seedColumn: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe('The column of the seeded demo mino of this session.')
      .openapi({ example: 5 }),
    openingLevel: z
      .number()
      .int()
      .min(1, 'Opening level must be an integer from 1 to 10.')
      .max(10, 'Opening level must be an integer from 1 to 10.')
      .openapi({ example: 1 }),
    pieceIds: z
      .array(z.number().int().min(0).max(PIECE_CATALOG.length - 1))
      .min(2, 'pieceIds must hold one id more than the number of pieces.')
      .max(MAX_IMPORTED_PIECE_COUNT + 1)
      .openapi({ example: [0, 3, 5] }),
    pieces: z
      .array(
        z
          .string()
          .min(1)
          .max(200)
          .regex(
            IMPORTED_SESSION_ACTION_PATTERN,
            'Piece actions must use T, L, R, C, A, or H.',
          ),
      )
      .min(1)
      .max(MAX_IMPORTED_PIECE_COUNT)
      .openapi({ example: ['LCH', 'RT'] }),
  })
  .strict()
  .openapi('SessionImportRequest')

/** The stored values of one imported session. */
export const SessionImportSchema = z
  .object({
    sessionId: UuidV7Schema,
    score: NonNegativeCountSchema,
    clearedLines: NonNegativeCountSchema,
    blocks: NonNegativeCountSchema,
    stored: z
      .boolean()
      .describe('True when the store holds the session of this import.')
      .openapi({ example: true }),
    replacedSessionId: UuidV7Schema.optional().describe(
      'The session that this replay replaced, when it replaced one.',
    ),
  })
  .openapi('SessionImport')

const BEST_SESSION_COUNT_MESSAGE = `High score session count must be an integer from 1 to ${MAX_BEST_SESSION_COUNT}.`

/** The `bestSessionCount` query parameter of the two best-session reads. */
export const BestSessionCountQuerySchema = z
  .object({
    bestSessionCount: z.coerce
      .number({ error: BEST_SESSION_COUNT_MESSAGE })
      .int(BEST_SESSION_COUNT_MESSAGE)
      .min(1, BEST_SESSION_COUNT_MESSAGE)
      .max(MAX_BEST_SESSION_COUNT, BEST_SESSION_COUNT_MESSAGE)
      .default(DEFAULT_BEST_SESSION_COUNT)
      .openapi({
        param: {
          name: 'bestSessionCount',
          in: 'query',
          required: false,
          description: 'The most best sessions of the game to return.',
        },
      }),
  })
  .openapi('BestSessionCountQuery')

/** Path parameters for one high-score detail request. */
export const HighScoreDetailParamsSchema = uuidPathParam(
  'sessionId',
  'High score session id',
).openapi('HighScoreDetailParams')

export const UserSchema = z
  .object({
    id: UuidV7Schema,
    name: NameTextSchema,
    type: UserTypeSchema,
    engineId: EngineIdSchema.optional(),
    isAdmin: z.boolean(),
  })
  .openapi('User') satisfies z.ZodType<User>

export const UserListSchema = z
  .object({
    users: z.array(UserSchema).readonly(),
  })
  .openapi('UserList')

const USER_SETTINGS_LEVEL_MESSAGE = `Game startingLevel must be an integer from ${MIN_GAME_LEVEL} to ${MAX_GAME_LEVEL}.`
const USER_SETTINGS_BODY_MESSAGE = 'User settings request body must be a JSON object.'
const USER_SETTINGS_ENGINE_COUNT_MESSAGE = `Game demoEngines must hold at most ${MAX_SELECTED_DEMO_ENGINE_COUNT} ids.`
const USER_SETTINGS_ENGINE_UNIQUE_MESSAGE = 'Game demoEngines must hold unique ids.'

/** The rotate direction of one user's game settings. */
export const UserSettingsRotateDirectionSchema = z
  .enum(['clockwise', 'counterclockwise'])
  .openapi('UserSettingsRotateDirection')

/** The ordered rail selection of one user's game settings. */
export const UserSettingsDemoEnginesSchema = z
  .array(EngineIdSchema)
  .max(MAX_SELECTED_DEMO_ENGINE_COUNT, USER_SETTINGS_ENGINE_COUNT_MESSAGE)
  .superRefine((ids, context) => {
    if (new Set(ids).size !== ids.length) {
      context.addIssue({
        code: 'custom',
        message: USER_SETTINGS_ENGINE_UNIQUE_MESSAGE,
      })
    }

    for (const id of ids) {
      if (!isSelectableDemoEngineId(id)) {
        context.addIssue({
          code: 'custom',
          message: `Game demoEngines holds an unknown or unselectable id '${id}'.`,
        })
      }
    }
  })
  .readonly()
  .openapi('UserSettingsDemoEngines')

/** One user's stored settings document. Every group and field is optional. */
export const UserSettingsSchema = z
  .object({
    highScores: z
      .object({
        showAi: z.boolean().optional(),
      })
      .strict()
      .optional(),
    game: z
      .object({
        rotateDirection: UserSettingsRotateDirectionSchema.optional(),
        startingLevel: z
          .number()
          .int(USER_SETTINGS_LEVEL_MESSAGE)
          .min(MIN_GAME_LEVEL, USER_SETTINGS_LEVEL_MESSAGE)
          .max(MAX_GAME_LEVEL, USER_SETTINGS_LEVEL_MESSAGE)
          .optional(),
        showNextPiece: z.boolean().optional(),
        demoEngines: UserSettingsDemoEnginesSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .openapi('UserSettings') satisfies z.ZodType<UserSettings>

/** The replace body of one user's settings. */
export const UpdateUserSettingsRequestSchema = z
  .object(
    {
      settings: UserSettingsSchema,
    },
    { error: USER_SETTINGS_BODY_MESSAGE },
  )
  .strict()
  .openapi('UpdateUserSettingsRequest')

/** The settings answer of the read and replace operations. */
export const UserSettingsResponseSchema = z
  .object({
    settings: UserSettingsSchema,
    updated: UtcDateSchema.nullable(),
  })
  .openapi('UserSettingsResponse') satisfies z.ZodType<UserSettingsSnapshot>

const AUTH_NAME_MESSAGE = `Name must hold 1 to ${USER_NAME_MAX_LENGTH} characters.`
const AUTH_NAME_REQUIRED_MESSAGE = 'User name is required.'
const AUTH_PASSWORD_MESSAGE = `Password must hold ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`
const LOGIN_PASSWORD_MESSAGE = `Password must hold 1 to ${PASSWORD_MAX_LENGTH} characters.`
const AUTH_BODY_MESSAGE = jsonObjectBodyMessage('Authentication')
const AUTH_HEADER_DESCRIPTION =
  'The bearer token of one authentication session, as `Bearer ptx_...`.'

/** The shared name rule of register and login. */
const authName = z
  .string({ error: AUTH_NAME_REQUIRED_MESSAGE })
  .trim()
  .min(1, AUTH_NAME_MESSAGE)
  .max(USER_NAME_MAX_LENGTH, AUTH_NAME_MESSAGE)

/** The password rule of register. Login accepts the stored value as it is. */
const authPassword = z
  .string({ error: AUTH_PASSWORD_MESSAGE })
  .min(PASSWORD_MIN_LENGTH, AUTH_PASSWORD_MESSAGE)
  .max(PASSWORD_MAX_LENGTH, AUTH_PASSWORD_MESSAGE)

export const RegisterRequestSchema = z
  .object({ name: authName, password: authPassword }, { error: AUTH_BODY_MESSAGE })
  .strict()
  .openapi('RegisterRequest')

export const LoginRequestSchema = z
  .object(
    {
      name: authName,
      password: z
        .string({ error: LOGIN_PASSWORD_MESSAGE })
        .min(1, LOGIN_PASSWORD_MESSAGE)
        .max(PASSWORD_MAX_LENGTH, LOGIN_PASSWORD_MESSAGE),
    },
    { error: AUTH_BODY_MESSAGE },
  )
  .strict()
  .openapi('LoginRequest')

/** The issued session that register and login answer. */
export const AuthSessionSchema = z
  .object({
    token: z.string().min(1),
    expiresAt: UtcDateSchema,
    user: UserSchema,
  })
  .openapi('AuthSession')

/** The current session of one request, without the token value. */
export const AuthSessionInfoSchema = z
  .object({
    user: UserSchema,
    expiresAt: UtcDateSchema,
  })
  .openapi('AuthSessionInfo')

/**
 * The documented `authorization` header. The value stays optional in the
 * schema, so the handler answers `401` with its own message rather than a
 * generic `400` from the validator.
 */
export const AuthHeadersSchema = z.object({
  authorization: z
    .string()
    .optional()
    .openapi({
      param: { name: 'authorization', in: 'header', required: true },
      description: AUTH_HEADER_DESCRIPTION,
      example: 'Bearer ptx_0000000000000000000000000000000000000000000',
    }),
})

/** The compact game body that the create-game route returns. */
export interface CompactPentixGame {
  readonly id: string
  readonly name: string
  readonly width: number
  readonly height: number
  /** One base64 byte per cell: `0` is empty and `pieceId + 1` is settled. */
  readonly cells: string
  /** One base64 byte per available piece id. */
  readonly availablePieceIds: string
  /** One base64 byte per piece id. */
  readonly pieceIds: string
}

export const CompactPentixGameSchema = z
  .object({
    id: UuidV7Schema,
    name: z.string(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    cells: base64TextSchema('Cells'),
    availablePieceIds: base64TextSchema('Available piece ids'),
    pieceIds: base64TextSchema('Piece ids'),
  })
  .openapi('PentixGame') satisfies z.ZodType<CompactPentixGame>

/** The documented game body. It carries the compact fields, not a snapshot. */
export const PentixGameSchema = CompactPentixGameSchema

/** Path parameters for one replay target read. */
export const ReplayTargetParamsSchema = uuidPathParam(
  'sessionId',
  'High score session id',
).openapi('ReplayTargetParams')

const REPLAY_LEVEL_MESSAGE = `Replay level must be an integer from ${MIN_GAME_LEVEL} to ${MAX_GAME_LEVEL}.`

/**
 * One stored row reduced to the game of a replay. The body carries no action log
 * and no board line, because `game.pieceIds` and `game.cells` hold both values.
 */
export const ReplayTargetSchema = z
  .object({
    sessionId: UuidV7Schema,
    game: CompactPentixGameSchema,
    level: z
      .number()
      .int(REPLAY_LEVEL_MESSAGE)
      .min(MIN_GAME_LEVEL, REPLAY_LEVEL_MESSAGE)
      .max(MAX_GAME_LEVEL, REPLAY_LEVEL_MESSAGE)
      .optional()
      .openapi({ example: 9 }),
  })
  .openapi('ReplayTarget') satisfies z.ZodType<ReplayTarget>

/** Path parameters for one game replay request. */
export const GameReplayParamsSchema = uuidPathParam(
  'gameId',
  'Game id',
).openapi('GameReplayParams')

export const GameSessionStatusSchema = z
  .enum(['active', 'game-over'])
  .openapi('GameSessionStatus')

export const GameSessionActionCountsSchema = z
  .object({
    moves: z.number().int(),
    rotates: z.number().int(),
    drops: z.number().int(),
  })
  .openapi('GameSessionActionCounts') satisfies z.ZodType<GameSessionActionCounts>

export const GameSessionStatisticsSchema = z
  .object({
    score: z.number().int(),
    level: z.number().int(),
    clearedLines: z.number().int(),
    blocks: z.number().int(),
    actions: GameSessionActionCountsSchema,
    pieceCounts: z.record(PieceKeySchema, z.number().int()),
  })
  .openapi('GameSessionStatistics') satisfies z.ZodType<GameSessionStatistics>

export const ActivePieceStateSchema = z
  .object({
    key: PieceKeySchema,
    angle: RotationAngleSchema,
    origin: z.object({
      row: z.number().int(),
      column: z.number().int(),
    }),
  })
  .openapi('ActivePieceState') satisfies z.ZodType<ActivePieceState>

/** The compact session body that every game-session operation returns. */
export interface CompactPentixGameSession {
  readonly id: string
  readonly userId: string
  readonly gameId: string
  readonly status: GameSessionStatus
  readonly width: number
  readonly height: number
  /** One base64 byte per cell: `0` is empty and `pieceId + 1` is settled. */
  readonly cells: string
  readonly statistics: GameSessionStatistics
  readonly activePiece: ActivePieceState
  readonly nextPieceKey: PieceKey
  readonly nextPieceIndex: number
}

export const CompactPentixGameSessionSchema = z
  .object({
    id: UuidV7Schema,
    userId: UuidV7Schema,
    gameId: UuidV7Schema,
    status: GameSessionStatusSchema,
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    cells: base64TextSchema('Cells'),
    statistics: GameSessionStatisticsSchema,
    activePiece: ActivePieceStateSchema,
    nextPieceKey: PieceKeySchema,
    nextPieceIndex: z.number().int(),
  })
  .openapi('PentixGameSession') satisfies z.ZodType<CompactPentixGameSession>

/** The documented session body. It carries the compact fields, not a snapshot. */
export const PentixGameSessionSchema = CompactPentixGameSessionSchema

const SESSION_ACTION_PATTERN = /^[TLRCAH]*$/u

export const GameReplayGameSchema = z
  .object({
    id: UuidV7Schema,
    name: z.string(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    board: z
      .string()
      .regex(/^[01]*$/u, 'Board must hold only 0 and 1 characters.'),
    pieceIds: base64TextSchema('Piece ids'),
  })
  .openapi('GameReplayGame') satisfies z.ZodType<GameReplayGameView>

export const GameReplaySessionSchema = z
  .object({
    sessionId: UuidV7Schema,
    userId: UuidV7Schema,
    name: NameTextSchema,
    engineId: EngineIdSchema.optional(),
    type: UserTypeSchema,
    level: z.number().int().optional(),
    seedColumn: z.number().int().optional(),
    score: NonNegativeCountSchema,
    clearedLines: NonNegativeCountSchema,
    blocks: NonNegativeCountSchema,
    achievedAt: UtcDateSchema,
    actions: z
      .array(
        z
          .string()
          .regex(
            SESSION_ACTION_PATTERN,
            'Actions must use T, L, R, C, A, or H.',
          ),
      )
      .readonly(),
  })
  .openapi('GameReplaySession') satisfies z.ZodType<ReplaySession>

export const GameReplaySchema = z
  .object({
    game: GameReplayGameSchema,
    bestSessions: z.array(GameReplaySessionSchema).readonly(),
  })
  .openapi('GameReplay') satisfies z.ZodType<GameReplay>

export const HighScoreDetailStatisticsSchema = z
  .object({
    score: z.number().int(),
    level: z.number().int(),
    clearedLines: z.number().int(),
    blocks: z.number().int(),
    actions: GameSessionActionCountsSchema,
  })
  .openapi('HighScoreDetailStatistics') satisfies z.ZodType<HighScoreDetailStatistics>

export const HighScoreSessionSummarySchema = z
  .object({
    sessionId: UuidV7Schema,
    userId: UuidV7Schema,
    name: NameTextSchema,
    type: UserTypeSchema,
    score: NonNegativeCountSchema,
    clearedLines: NonNegativeCountSchema,
    blocks: NonNegativeCountSchema,
    achievedAt: UtcDateSchema,
  })
  .openapi('HighScoreSessionSummary') satisfies z.ZodType<BestSessionSummary>

export const HighScoreDetailSchema = z
  .object({
    sessionId: UuidV7Schema,
    name: NameTextSchema,
    score: NonNegativeCountSchema,
    achievedAt: UtcDateSchema,
    type: UserTypeSchema,
    gameId: UuidV7Schema,
    statistics: HighScoreDetailStatisticsSchema,
    bestSessions: z.array(HighScoreSessionSummarySchema).readonly(),
  })
  .openapi('HighScoreDetail') satisfies z.ZodType<HighScoreDetail>

export const DemoRunStatusSchema = z
  .enum(['queued', 'running', 'completed', 'failed'])
  .openapi('DemoRunStatus')

export const DemoRunGameStandingSchema = z
  .object({
    engineId: z.string(),
    points: z.number(),
    lines: z.number().int(),
    pieces: z.number().int(),
    playingTimeMs: z.number(),
  })
  .openapi('DemoRunGameStanding') satisfies z.ZodType<DemoRunGameStanding>

export const DemoRunEngineStandingSchema = z
  .object({
    engineId: z.string(),
    name: z.string(),
    totalPoints: z.number(),
    totalLines: z.number().int(),
    totalPieces: z.number().int(),
    playingTimeMs: z.number(),
    playingTimePer1000PiecesMs: z.number().nullable(),
  })
  .openapi('DemoRunEngineStanding') satisfies z.ZodType<DemoRunEngineStanding>

export const DemoRunGameResultSchema = z
  .object({
    index: z.number().int().nonnegative(),
    id: UuidV7Schema,
    standings: z.array(DemoRunGameStandingSchema).readonly(),
  })
  .openapi('DemoRunGameResult') satisfies z.ZodType<DemoRunGameResult>

export const DemoRunSnapshotSchema = z
  .object({
    id: UuidV7Schema,
    status: DemoRunStatusSchema,
    gameCount: z.number().int(),
    completedGameCount: z.number().int(),
    engines: z.array(DemoRunEngineStandingSchema).readonly(),
    games: z.array(DemoRunGameResultSchema).readonly(),
    error: z.string().optional(),
  })
  .openapi('DemoRunSnapshot') satisfies z.ZodType<DemoRunSnapshot>

/** An object body that must be present. The required-body routes use it. */
export const CreateUserRequestSchema = z
  .object(
    {
      name: z
        .string({ error: 'User name is required.' })
        .trim()
        .min(1, 'User name must not be empty.'),
    },
    jsonObjectBodyMessage('User'),
  )
  .openapi('CreateUserRequest')

export const CreateGameRequestSchema = z
  .object(
    {
      name: z
        .string({ error: 'Game name must be a string when supplied.' })
        .trim()
        .optional(),
    },
    jsonObjectBodyMessage('Game'),
  )
  .openapi('CreateGameRequest')

const GAME_SESSION_USER_ID_REQUIRED_MESSAGE = 'Game session userId is required.'
const GAME_SESSION_USER_ID_MESSAGE = 'Game session userId must be a string.'
const GAME_SESSION_GAME_ID_MESSAGE =
  'Game session gameId must be a string, null, or omitted.'

export const CreateGameSessionRequestSchema = z
  .object(
    {
      userId: z
        .string({ error: GAME_SESSION_USER_ID_REQUIRED_MESSAGE })
        .trim()
        .min(1, GAME_SESSION_USER_ID_MESSAGE),
      gameId: z
        .union([z.string({ error: GAME_SESSION_GAME_ID_MESSAGE }), z.null()])
        .optional(),
    },
    jsonObjectBodyMessage('Game session'),
  )
  .openapi('CreateGameSessionRequest')

const DEMO_RUN_GAME_COUNT_MESSAGE =
  'Demo run gameCount must be an integer from 1 to 256.'

export const StartDemoRunRequestSchema = z
  .object(
    {
      gameCount: z
        .number({ error: DEMO_RUN_GAME_COUNT_MESSAGE })
        .int(DEMO_RUN_GAME_COUNT_MESSAGE)
        .min(1, DEMO_RUN_GAME_COUNT_MESSAGE)
        .max(256, DEMO_RUN_GAME_COUNT_MESSAGE)
        .optional(),
    },
    jsonObjectBodyMessage('Demo run'),
  )
  .openapi('StartDemoRunRequest')

const LOG_LEVEL_MESSAGE = `Log level must be one of: ${LOG_LEVELS.join(', ')}.`
const LOG_TIME_MESSAGE = 'Log time must be a UTC date string.'
const LOG_MESSAGE_LENGTH_MESSAGE = `Log message must hold 1 to ${CLIENT_LOG_MAX_MESSAGE_LENGTH} characters.`
const LOG_CONTEXT_KEY_COUNT_MESSAGE = `Log context must hold at most ${CLIENT_LOG_MAX_CONTEXT_KEY_COUNT} keys.`
const LOG_CONTEXT_VALUE_MESSAGE = `Log context value must hold at most ${CLIENT_LOG_MAX_CONTEXT_VALUE_LENGTH} characters.`
const LOG_ERROR_TEXT_MESSAGE = `Log error text must hold at most ${CLIENT_LOG_MAX_ERROR_TEXT_LENGTH} characters.`
const LOG_ERROR_STACK_MESSAGE = `Log error stack must hold at most ${CLIENT_LOG_MAX_STACK_LENGTH} characters.`
const LOG_BATCH_COUNT_MESSAGE = `Client log batch must hold 1 to ${CLIENT_LOG_MAX_RECORD_COUNT} records.`

/** The serialized length of one context value. */
function contextValueLength(value: unknown): number {
  const text = JSON.stringify(value)

  return text === undefined ? 0 : text.length
}

export const LogLevelSchema = z
  .enum(LOG_LEVELS, { error: LOG_LEVEL_MESSAGE })
  .openapi('LogLevel')

/** A flat context: at most 20 keys, and at most 1000 characters per value. */
export const LogContextSchema = z
  .record(z.string().min(1), z.unknown())
  .refine(
    (value) => Object.keys(value).length <= CLIENT_LOG_MAX_CONTEXT_KEY_COUNT,
    { message: LOG_CONTEXT_KEY_COUNT_MESSAGE },
  )
  .refine(
    (value) =>
      Object.values(value).every(
        (entry) =>
          contextValueLength(entry) <= CLIENT_LOG_MAX_CONTEXT_VALUE_LENGTH,
      ),
    { message: LOG_CONTEXT_VALUE_MESSAGE },
  )

export const LogErrorSchema = z
  .object({
    name: z
      .string()
      .min(1)
      .max(CLIENT_LOG_MAX_ERROR_TEXT_LENGTH, LOG_ERROR_TEXT_MESSAGE),
    message: z
      .string()
      .max(CLIENT_LOG_MAX_ERROR_TEXT_LENGTH, LOG_ERROR_TEXT_MESSAGE),
    stack: z
      .string()
      .max(CLIENT_LOG_MAX_STACK_LENGTH, LOG_ERROR_STACK_MESSAGE)
      .optional(),
  })
  .openapi('LogError')

export const LogRecordSchema = z
  .object({
    time: z.string().regex(UTC_DATE_PATTERN, LOG_TIME_MESSAGE),
    level: LogLevelSchema,
    message: z
      .string()
      .min(1, LOG_MESSAGE_LENGTH_MESSAGE)
      .max(CLIENT_LOG_MAX_MESSAGE_LENGTH, LOG_MESSAGE_LENGTH_MESSAGE),
    context: LogContextSchema.optional(),
    error: LogErrorSchema.optional(),
  })
  .openapi('LogRecord')

export const ClientLogBatchSchema = z
  .object(
    {
      records: z
        .array(LogRecordSchema)
        .min(1, LOG_BATCH_COUNT_MESSAGE)
        .max(CLIENT_LOG_MAX_RECORD_COUNT, LOG_BATCH_COUNT_MESSAGE),
    },
    jsonObjectBodyMessage('Client log'),
  )
  .openapi('ClientLogBatch')

export const ClientLogReceiptSchema = z
  .object({ acceptedRecordCount: z.number().int() })
  .openapi('ClientLogReceipt')

/**
 * The documented client log headers. The correlation id stays optional and
 * unconstrained, because the middleware replaces a malformed value and never
 * fails a request on it.
 */
export const ClientLogHeadersSchema = z.object({
  [CORRELATION_ID_HEADER]: z.string().optional().openapi({
    description: `The page correlation id. The server accepts 1 to ${CORRELATION_ID_MAX_LENGTH} characters of A-Z, a-z, 0-9, dot, underscore, and hyphen.`,
  }),
})
