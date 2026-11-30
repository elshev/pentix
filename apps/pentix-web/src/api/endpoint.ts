/** The high-score list path. */
export const HIGH_SCORE_PATH = '/v1/high-scores'

/** The finished-session import path. */
export const SESSION_IMPORT_PATH = '/v1/session-imports'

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
  const trimmed = origin.trim().replace(/\/+$/u, '')

  return `${trimmed}${HIGH_SCORE_PATH}?type=${type}`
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
  const trimmed = origin.trim().replace(/\/+$/u, '')

  return `${trimmed}${SESSION_IMPORT_PATH}`
}
