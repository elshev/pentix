import { versionedPath } from '#pentix/core'

import { configuredServerOrigin } from '../api/endpoint.ts'

/** The client log endpoint path. */
export const CLIENT_LOG_PATH = versionedPath('/client-logs')

/**
 * Returns the client log endpoint for one origin. An empty origin means the
 * page origin, so the path stays relative.
 */
export function clientLogEndpoint(origin: string): string {
  const trimmed = origin.trim().replace(/\/+$/u, '')

  return `${trimmed}${CLIENT_LOG_PATH}`
}

/**
 * Reads `VITE_PENTIX_SERVER_ORIGIN`. An absent or empty value means the page
 * origin. The high-score read and the log batch share that one rule.
 */
export function configuredClientLogOrigin(): string {
  return configuredServerOrigin()
}
