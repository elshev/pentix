/** Every API path of this client. `pentix-core` owns the version segment. */
import { versionedPath } from '#pentix/core'

/** The high-score list path. */
export const HIGH_SCORE_PATH = versionedPath('/high-scores')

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

/** The table set of one high-score read. */
export type HighScoreListType = 'human' | 'both'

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

/**
 * Reads `VITE_PENTIX_SERVER_ORIGIN`. An absent or empty value means the page
 * origin. The name is read at call time, so a test can run without Vite.
 */
export function configuredServerOrigin(): string {
  const env = import.meta.env as unknown as
    | { readonly VITE_PENTIX_SERVER_ORIGIN?: string }
    | undefined

  return env?.VITE_PENTIX_SERVER_ORIGIN?.trim() ?? ''
}

/** Returns the finished-session import endpoint for one origin. */
export function sessionImportEndpoint(origin: string): string {
  return originEndpoint(origin, SESSION_IMPORT_PATH)
}

/** Returns the endpoint of one API path for one origin. */
function originEndpoint(origin: string, path: string): string {
  const trimmed = origin.trim().replace(/\/+$/u, '')

  return `${trimmed}${path}`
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
