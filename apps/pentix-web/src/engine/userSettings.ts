/** Maps one stored settings document to the values the game screen shows. */
import {
  mergeUserSettings,
  normalizeDemoEngineIds,
  type UserSettings,
} from '#pentix/core'

import type { GameSettings } from './gameReducer.ts'

/** Reads the game settings of one stored document, keeping every default. */
export function gameSettingsFromUserSettings(
  settings: UserSettings,
): GameSettings {
  const merged = mergeUserSettings(settings)

  return {
    rotateDirection: merged.game.rotateDirection,
    showNextPiece: merged.game.showNextPiece,
    startingLevel: merged.game.startingLevel,
    demoEngineIds: normalizeDemoEngineIds(settings),
  }
}

/** Reads the shared AI checkbox value of one stored document. */
export function showAiScoresFromUserSettings(
  settings: UserSettings,
): boolean {
  return mergeUserSettings(settings).highScores.showAi
}

/** Builds the full document that a change of the screen writes back. */
export function userSettingsFromGameSettings(
  settings: GameSettings,
  showAiScores: boolean,
): UserSettings {
  return {
    highScores: { showAi: showAiScores },
    game: {
      rotateDirection: settings.rotateDirection,
      startingLevel: settings.startingLevel,
      showNextPiece: settings.showNextPiece,
      demoEngines: settings.demoEngineIds,
    },
  }
}

/** The values that one settings hydration applied to the screen. */
export interface PendingSettingsHydration {
  readonly settings: GameSettings
  readonly showAi: boolean
}

/** What the save effect does with one pending hydration. */
export interface SettingsSaveDecision {
  /** True when the effect must not save on this render. */
  readonly wait: boolean
  /** The hydration that still waits for its applied render, if any. */
  readonly pending?: PendingSettingsHydration
  /** True when a user AI choice differs from the hydrated value. */
  readonly saveAfterHydration: boolean
}

/**
 * Decides one save-effect run. A hydration render never writes. Once the
 * reducer has applied the hydrated settings, the pending value clears. An AI
 * choice made while the read was in flight then writes once.
 */
export function settingsSaveDecision(
  settings: GameSettings,
  showAiScores: boolean,
  pending: PendingSettingsHydration | undefined,
): SettingsSaveDecision {
  if (pending === undefined) {
    return { wait: false, saveAfterHydration: false }
  }

  if (settings === pending.settings) {
    return {
      wait: true,
      saveAfterHydration: showAiScores !== pending.showAi,
    }
  }

  return { wait: true, pending, saveAfterHydration: false }
}
