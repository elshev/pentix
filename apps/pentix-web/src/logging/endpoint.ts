import { versionedPath } from '#pentix/core'

import { originEndpoint } from '../api/request.ts'

/** The client log endpoint path. */
export const CLIENT_LOG_PATH = versionedPath('/client-logs')

/**
 * Returns the client log endpoint for one origin. An empty origin means the
 * page origin, so the path stays relative.
 */
export function clientLogEndpoint(origin: string): string {
  return originEndpoint(origin, CLIENT_LOG_PATH)
}
