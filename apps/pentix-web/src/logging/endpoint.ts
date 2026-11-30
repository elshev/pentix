/** The client log endpoint path. */
export const CLIENT_LOG_PATH = '/v1/client-logs'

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
 * origin. The name is read at call time, so a test can run without Vite.
 */
export function configuredClientLogOrigin(): string {
  const env = import.meta.env as unknown as
    | { readonly VITE_PENTIX_SERVER_ORIGIN?: string }
    | undefined

  return env?.VITE_PENTIX_SERVER_ORIGIN?.trim() ?? ''
}
