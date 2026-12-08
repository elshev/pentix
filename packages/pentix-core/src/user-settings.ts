/** Per-user settings document and its one default value. */
import type { DemoEngineId } from './demo-engine.js'
import { defaultDemoEngineIds } from './demo-engines/index.js'
import { DEFAULT_DEMO_STARTING_LEVEL } from './demo-play.js'
import type { RotateDirection } from './session-engine.js'

/** The high-score surface of one user's settings. */
export interface UserHighScoreSettings {
  /** Whether the high-score surface shows AI rows beside the human rows. */
  readonly showAi?: boolean
}

/** The game settings of one user. */
export interface UserGameSettings {
  readonly rotateDirection?: RotateDirection
  /** An integer from the shared minimum to the shared maximum game level. */
  readonly startingLevel?: number
  readonly showNextPiece?: boolean
  /** The ordered rail engine ids. An absent field means the default rail. */
  readonly demoEngines?: readonly DemoEngineId[]
}

/**
 * The stored settings document of one user. Every group and every field is
 * optional, so the empty object is a valid document and means every default.
 */
export interface UserSettings {
  readonly highScores?: UserHighScoreSettings
  readonly game?: UserGameSettings
}

/** The stored document of one user and the UTC date of its last replace. */
export interface UserSettingsSnapshot {
  readonly settings: UserSettings
  readonly updated: string | null
}

/** The effective settings of a user who stored no value for a field. */
export interface DefaultUserSettings {
  readonly highScores: Readonly<{ readonly showAi: boolean }>
  readonly game: Readonly<{
    readonly rotateDirection: RotateDirection
    readonly startingLevel: number
    readonly showNextPiece: boolean
    readonly demoEngines: readonly DemoEngineId[]
  }>
}

/**
 * The one default settings value. A reader merges a stored document over this
 * value, so a missing group or field keeps the value below.
 */
export const DEFAULT_USER_SETTINGS: DefaultUserSettings = Object.freeze({
  highScores: Object.freeze({ showAi: false }),
  game: Object.freeze({
    rotateDirection: 'counterclockwise',
    startingLevel: DEFAULT_DEMO_STARTING_LEVEL,
    showNextPiece: false,
    demoEngines: defaultDemoEngineIds(),
  }),
})

/**
 * Merges one stored document over `DEFAULT_USER_SETTINGS`. A missing group or
 * field keeps its default, so the empty object answers the defaults.
 */
export function mergeUserSettings(
  settings: UserSettings,
): DefaultUserSettings {
  return Object.freeze({
    highScores: Object.freeze({
      showAi:
        settings.highScores?.showAi ?? DEFAULT_USER_SETTINGS.highScores.showAi,
    }),
    game: Object.freeze({
      rotateDirection:
        settings.game?.rotateDirection ??
        DEFAULT_USER_SETTINGS.game.rotateDirection,
      startingLevel:
        settings.game?.startingLevel ??
        DEFAULT_USER_SETTINGS.game.startingLevel,
      showNextPiece:
        settings.game?.showNextPiece ??
        DEFAULT_USER_SETTINGS.game.showNextPiece,
      demoEngines:
        settings.game?.demoEngines ?? DEFAULT_USER_SETTINGS.game.demoEngines,
    }),
  })
}
