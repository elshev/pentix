/** Every API path of this client. `pentix-core` owns the version segment. */
import { versionedPath, type UserType } from '#pentix/core'

import { readEnv } from '../config/env.ts'
import { originEndpoint } from './request.ts'

/** The high-score list path. */
export const HIGH_SCORE_PATH = versionedPath('/high-scores')

/** The replay target suffix of one stored high-score row. */
const REPLAY_TARGET_SUFFIX = '/replay'

/** The finished-session import path. */
export const SESSION_IMPORT_PATH = versionedPath('/session-imports')

/** The registration path. */
export const AUTH_REGISTER_PATH = versionedPath('/auth/register')

/** The login path. */
export const AUTH_LOGIN_PATH = versionedPath('/auth/login')

/** The logout path. */
export const AUTH_LOGOUT_PATH = versionedPath('/auth/logout')

/** The current-session path. */
export const AUTH_SESSION_PATH = versionedPath('/auth/session')

/** The settings suffix of one user. */
export const USER_SETTINGS_PATH = '/settings'

/** The table set of one high-score read: one user type or both tables. */
export type HighScoreListType = UserType | 'both'

/** Returns the table set that the `AI` checkbox names. */
export function highScoreListType(showAiScores: boolean): HighScoreListType {
  return showAiScores ? 'both' : 'human'
}

/**
 * Returns the high-score endpoint for one origin and table set. An empty
 * origin means the page origin, so the path stays relative.
 */
export function highScoreEndpoint(
  origin: string,
  type: HighScoreListType,
): string {
  return originEndpoint(origin, `${HIGH_SCORE_PATH}?type=${type}`)
}

/**
 * Returns the game high-score endpoint for one origin, one session id, and one
 * table set. An empty origin means the page origin, so the path stays relative.
 */
export function gameHighScoreEndpoint(
  origin: string,
  sessionId: string,
  type: HighScoreListType,
): string {
  return originEndpoint(
    origin,
    `${HIGH_SCORE_PATH}/${encodeURIComponent(sessionId)}/game?type=${type}`,
  )
}

/** Returns the replay target endpoint for one origin and one session id. */
export function replayTargetEndpoint(
  origin: string,
  sessionId: string,
): string {
  return originEndpoint(
    origin,
    `${HIGH_SCORE_PATH}/${encodeURIComponent(sessionId)}${REPLAY_TARGET_SUFFIX}`,
  )
}

/**
 * Reads the server origin. An absent or empty value means the page origin, so
 * the request path stays relative.
 */
export function configuredServerOrigin(): string {
  return readEnv('VITE_PENTIX_SERVER_ORIGIN')
}

/** Returns the finished-session import endpoint for one origin. */
export function sessionImportEndpoint(origin: string): string {
  return originEndpoint(origin, SESSION_IMPORT_PATH)
}

/** Returns the registration endpoint for one origin. */
export function authRegisterEndpoint(origin: string): string {
  return originEndpoint(origin, AUTH_REGISTER_PATH)
}

/** Returns the login endpoint for one origin. */
export function authLoginEndpoint(origin: string): string {
  return originEndpoint(origin, AUTH_LOGIN_PATH)
}

/** Returns the logout endpoint for one origin. */
export function authLogoutEndpoint(origin: string): string {
  return originEndpoint(origin, AUTH_LOGOUT_PATH)
}

/** Returns the current-session endpoint for one origin. */
export function authSessionEndpoint(origin: string): string {
  return originEndpoint(origin, AUTH_SESSION_PATH)
}

/** Returns the settings endpoint of one user for one origin. */
export function userSettingsEndpoint(
  origin: string,
  userId: string,
): string {
  return originEndpoint(
    origin,
    `${versionedPath('/users')}/${encodeURIComponent(userId)}${USER_SETTINGS_PATH}`,
  )
}
