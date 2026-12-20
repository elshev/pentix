/** Public API barrel for pentix-core, consumed through the `#pentix/core` subpath. */
export {
  AUTH_TOKEN_LENGTH,
  AUTH_TOKEN_PATTERN,
  AUTH_TOKEN_PREFIX,
  AUTH_TOKEN_RANDOM_BYTES,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USER_NAME_MAX_LENGTH,
} from './auth-token.js'
export {
  Board,
  createBoard,
  createBoardSnapshot,
  DEFAULT_BOARD_SIZE,
} from './board.js'
export type { BoardCell, BoardSize, BoardSnapshot } from './board.js'
export {
  decodeBoardCells,
  decodeBoardLine,
  decodePieceIds,
  encodeBoardCells,
  encodeBoardLine,
  encodePieceIds,
} from './compact-game.js'
export {
  capturePieceLock,
  decodePieceHistory,
  encodePieceHistory,
  PIECE_HISTORY_VERSION,
} from './game-history.js'
export type {
  CompactClearedLine,
  CompactPieceHistoryEntry,
  PieceHistoryDocument,
} from './game-history.js'
export {
  decodeTimestamp,
  encodeTimestamp,
  MAX_TIMESTAMP_MILLISECONDS,
} from './compact-values.js'
export { GAME_HIGH_SCORE_ROW_COUNT } from './high-scores.js'
export {
  compareUtcDates,
  formatUtcDateInZone,
  isUtcDate,
  millisFromUtcDate,
  utcDateFromInstant,
  utcDateFromMillis,
  utcInstantNow,
  utcMillisNow,
  UTC_DATE_PATTERN,
  UTC_ZONE,
} from './datetime.js'
export type { UtcDateFormatOptions } from './datetime.js'
export {
  createPentixGame,
  createTetrisGame,
  ensurePentixGamePieceAtIndex,
  mergePentixGame,
} from './game.js'
export type {
  CreatePentixGameOptions,
  PentixGame,
  PieceIdSelector,
} from './game.js'
export {
  EXTRA_LEVEL_BLOCK_COUNTS,
  MAX_EXTRA_LEVEL,
  MAX_GAME_LEVEL,
  MIN_GAME_LEVEL,
  advancePentixGameSession,
  createPentixGameSession,
  extraLevelForBlockCount,
  formatLevelLabel,
  toGameSessionResult,
  withSessionLevel,
} from './session.js'
export type {
  ActivePieceState,
  AdvancePentixGameSessionResult,
  BoardPosition,
  CreatePentixGameSessionOptions,
  GameSessionActionCounts,
  GameSessionResult,
  GameSessionStatistics,
  GameSessionStatus,
  PentixGameSession,
} from './session.js'
export {
  appendPieceCode,
  applySessionAction,
  expandCompactDemoSessionLog,
  replayPentixGameSession,
  SESSION_ACTION_CODES,
  SESSION_ACTIONS,
} from './session-log.js'
export type {
  CompactSessionActionLog,
  PieceActionLog,
  SessionAction,
  SessionActionLog,
} from './session-log.js'
export {
  getPieceDefinition,
  getPieceDefinitionById,
  PIECE_CATALOG,
  PIECES_BY_ID,
  PIECES_BY_KEY,
  drawablePieceIdsForExtraLevel,
} from './catalog.js'
export type { PieceKey } from './catalog.js'
export {
  getOccupiedOffsets,
  normalizeAngle,
  Piece,
  rotateOffset,
} from './piece.js'
export type {
  Offset,
  PieceDefinition,
  RotationAngle,
  RotationMode,
} from './piece.js'
export {
  canDemoPieceMoveDown,
  planDemoDestination,
  planDemoDestinationForOrientations,
  planDemoLastTickMove,
} from './demo.js'
export type {
  DemoDestination,
  DemoOrientationDestination,
} from './demo.js'
export {
  DEFAULT_DEMO_STARTING_LEVEL,
  DEMO_SEED_PIECE_KEY,
  advanceDemoPlayback,
  createDemoPlayback,
  createDemoSession,
  playDemoSession,
  withSeededDemoMino,
} from './demo-play.js'
export type {
  DemoPlayback,
  DemoPlaybackOptions,
  DemoPlaybackSlot,
  DemoPlayResult,
  DemoSessionOptions,
} from './demo-play.js'
export {
  DEMO_BENCHMARK_CASE_COUNT,
  DEMO_BENCHMARK_MAX_SEED_COLUMN,
  DEMO_BENCHMARK_MIN_SEED_COLUMN,
  DEMO_BENCHMARK_PIECE_COUNT,
  DEMO_BENCHMARK_SUITE_VERSION,
  formatDemoBenchmarkEntry,
  formatDemoBenchmarkHeader,
  formatDemoBenchmarkTitle,
  runDemoBenchmarkCase,
  runDemoBenchmarkSuite,
  validateDemoBenchmarkSuite,
} from './demo-benchmark.js'
export type {
  DemoBenchmarkCase,
  DemoBenchmarkResult,
  DemoBenchmarkRow,
  DemoBenchmarkSuite,
  DemoBenchmarkTitleParts,
  DemoBenchmarkTotals,
} from './demo-benchmark.js'
export {
  DEMO_ACTION_CODES,
  actionsToward,
  createDemoEngineInput,
  demoBoardOf,
  demoCanPlace,
  demoCanPlaceAt,
  demoLandingRow,
  demoOffsetCells,
  demoPieceCells,
  isDemoAction,
  isDemoLastTickAction,
} from './demo-actions.js'
export type {
  DemoAction,
  DemoActionLog,
  DemoBoard,
  DemoEngineInput,
  DemoLastTickAction,
  DemoPiece,
  DemoPieceCell,
  DemoPieceOrientation,
  DemoPosition,
} from './demo-actions.js'
export {
  adaptAuthoredPlan,
  PENTIX_SUB_BRANCHES,
  comparePentixSubBranch,
  rankPentixCandidates,
  scorePentixCandidate,
} from './demo-engine-toolkit.js'
export type {
  AuthoredPlan,
  PentixMetrics,
  PentixSubBranch,
  PentixSubBranchId,
} from './demo-engine-toolkit.js'
export { DEFAULT_DEMO_ENGINE_ID, DemoEngineRegistry } from './demo-engine.js'
export type {
  DemoEngine,
  DemoEngineId,
  DemoEngineSummary,
} from './demo-engine.js'
export {
  DEFAULT_DEMO_ENGINE_COUNT,
  MAX_SELECTED_DEMO_ENGINE_COUNT,
  builtInDemoEngines,
  chatGpt6LunaExtraHighDemoEngine,
  claudeOpus55ExtraDemoEngine,
  claudeSonnet55ExtraDemoEngine,
  deepseekV4Flash1107MaxDemoEngine,
  deepseekV4ProMaxDemoEngine,
  defaultDemoEngineIds,
  delphi5DemoEngine,
  demoEngineAvailableIds,
  demoEngineRegistry,
  gemini4ArgonHighDemoEngine,
  getDemoEngine,
  glm53FlashExtraDemoEngine,
  glm53MaxDemoEngine,
  isSelectableDemoEngineId,
  kimiK31ProMaxDemoEngine,
  mimoV26ProMaxDemoEngine,
  minimaxM31FlashExtraDemoEngine,
  minimaxM4XhighDemoEngine,
  normalizeDemoEngineIds,
  pentixDemoEngine,
  qwen4MaxXhighDemoEngine,
  randomDemoEngine,
} from './demo-engines/index.js'
export {
  GameSessionEngine,
  gameSessionEngine,
} from './session-engine.js'
export type { MoveDirection, RotateDirection } from './session-engine.js'
export {
  CORRELATION_ID_HEADER,
  CORRELATION_ID_MAX_LENGTH,
  CORRELATION_ID_PATTERN,
  normalizeCorrelationId,
} from './correlation.js'
export {
  LOG_LEVELS,
  createMemoryLogger,
  createNoopLogger,
  toLogErrorRecord,
} from './logging.js'
export type {
  ILogger,
  LogContext,
  LogErrorRecord,
  LogLevel,
  LogRecord,
  MemoryLogger,
  MemoryLoggerOptions,
} from './logging.js'
export {
  createUser,
  isUserType,
  USER_TYPES,
  USER_TYPES_BY_TABLE,
} from './user.js'
export type { CreateUserOptions, User, UserType } from './user.js'
export {
  DEFAULT_USER_SETTINGS,
  mergeUserSettings,
} from './user-settings.js'
export type {
  DefaultUserSettings,
  UserGameSettings,
  UserHighScoreSettings,
  UserSettings,
  UserSettingsSnapshot,
} from './user-settings.js'
export {
  API_BASE_PATH,
  API_DOCUMENT_VERSION,
  API_VERSION,
  versionedPath,
} from './api-version.js'
