/**
 * The per-user settings cache of the page. A signed-in player keeps the last
 * settings snapshot in `localStorage`, under a key that holds the user id, so
 * two players who share a browser never read each other's document.
 *
 * Every function takes the storage, so a test passes a stub. A browser without
 * `localStorage`, a malformed entry, or a storage that throws leaves the cache
 * empty and never stops the game.
 */
import {
  isUtcDate,
  MAX_GAME_LEVEL,
  MAX_SELECTED_DEMO_ENGINE_COUNT,
  MIN_GAME_LEVEL,
  type UserSettings,
  type UserSettingsSnapshot,
} from '#pentix/core'

/** The prefix of every cached settings key. */
const SETTINGS_CACHE_KEY_PREFIX = 'pentix.settings.'

/** The one cache shape that this build writes and reads. */
const SETTINGS_CACHE_VERSION = 1

/** The part of `Storage` that this module reads and writes. */
export interface SettingsStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** Returns the browser storage, or `undefined` when the page has none. */
export function browserSettingsStorage(): SettingsStorage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/** Returns the one cache key of a user. */
export function settingsCacheKey(userId: string): string {
  return `${SETTINGS_CACHE_KEY_PREFIX}${userId}`
}

/** True when one value is a plain JSON object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** True when every key of one object is in the allowed list. */
function hasOnlyKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
): boolean {
  return Object.keys(value).every((key) => allowed.includes(key))
}

/** True when one score group holds only the documented value. */
function isHighScoreSettings(value: unknown): boolean {
  return (
    isRecord(value) &&
    hasOnlyKeys(value, ['showAi']) &&
    (value.showAi === undefined || typeof value.showAi === 'boolean')
  )
}

/** True when one game group holds only the documented values. */
function isDemoEngines(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length <= MAX_SELECTED_DEMO_ENGINE_COUNT &&
    value.every((id) => typeof id === 'string' && id.length > 0) &&
    new Set(value).size === value.length
  )
}

function isGameSettings(value: unknown): boolean {
  if (!isRecord(value) || !hasOnlyKeys(value, [
    'rotateDirection',
    'startingLevel',
    'showNextPiece',
    'demoEngines',
  ])) {
    return false
  }

  if (value.demoEngines !== undefined && !isDemoEngines(value.demoEngines)) {
    return false
  }

  if (
    value.rotateDirection !== undefined &&
    value.rotateDirection !== 'clockwise' &&
    value.rotateDirection !== 'counterclockwise'
  ) {
    return false
  }

  if (
    value.showNextPiece !== undefined &&
    typeof value.showNextPiece !== 'boolean'
  ) {
    return false
  }

  return (
    value.startingLevel === undefined ||
    (typeof value.startingLevel === 'number' &&
      Number.isInteger(value.startingLevel) &&
      value.startingLevel >= MIN_GAME_LEVEL &&
      value.startingLevel <= MAX_GAME_LEVEL)
  )
}

/** Reads one document value, accepting only the fields of `UserSettings`. */
function settingsDocumentOf(value: unknown): UserSettings | undefined {
  if (!isRecord(value) || !hasOnlyKeys(value, ['highScores', 'game'])) {
    return undefined
  }

  if (
    value.highScores !== undefined &&
    !isHighScoreSettings(value.highScores)
  ) {
    return undefined
  }

  if (value.game !== undefined && !isGameSettings(value.game)) {
    return undefined
  }

  return value as UserSettings
}

/**
 * Reads the cached snapshot of one user. An absent, malformed, or older entry
 * answers `undefined`.
 */
export function readCachedUserSettings(
  storage: SettingsStorage | undefined,
  userId: string,
): UserSettingsSnapshot | undefined {
  if (storage === undefined) {
    return undefined
  }

  let value: unknown

  try {
    const text = storage.getItem(settingsCacheKey(userId))
    if (text === null) {
      return undefined
    }
    value = JSON.parse(text)
  } catch {
    return undefined
  }

  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return undefined
  }

  const entry = value as {
    readonly version?: unknown
    readonly settings?: unknown
    readonly updated?: unknown
  }

  if (entry.version !== SETTINGS_CACHE_VERSION) {
    return undefined
  }

  const settings = settingsDocumentOf(entry.settings)
  if (settings === undefined) {
    return undefined
  }

  if (
    entry.updated !== null &&
    (typeof entry.updated !== 'string' || !isUtcDate(entry.updated))
  ) {
    return undefined
  }

  return Object.freeze({ settings, updated: entry.updated })
}

/** Replaces the cached snapshot of one user. */
export function writeCachedUserSettings(
  storage: SettingsStorage | undefined,
  userId: string,
  snapshot: UserSettingsSnapshot,
): void {
  if (storage === undefined) {
    return
  }

  try {
    storage.setItem(
      settingsCacheKey(userId),
      JSON.stringify({
        version: SETTINGS_CACHE_VERSION,
        settings: snapshot.settings,
        updated: snapshot.updated,
      }),
    )
  } catch {
    // A full or blocked storage keeps the value for this page only.
  }
}
