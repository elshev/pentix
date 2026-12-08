/**
 * The one form of a client API request: the origin and the path, the bearer
 * header, and the JSON POST body.
 */

/** The answer of one call that never reached the server. */
export const UNAVAILABLE_MESSAGE =
  'PentixServer could not be reached. Try again.'

/**
 * True when one failed call means the server is unavailable: it never
 * answered, or it answered with a server error. Any other status is a server
 * decision that a cached fallback must not hide.
 */
export function isUnavailableStatus(status: number): boolean {
  return status === 0 || status >= 500
}

/**
 * Returns the endpoint of one API path for one origin. An empty origin means
 * the page origin, so the path stays relative.
 */
export function originEndpoint(origin: string, path: string): string {
  const trimmed = origin.trim().replace(/\/+$/u, '')

  return `${trimmed}${path}`
}

/** Returns the `authorization` value of one bearer token. */
export function bearerAuthorization(token: string): string {
  return `Bearer ${token}`
}

/**
 * Returns the JSON POST request of one body. A call with a token carries the
 * bearer header, and a call without one sends the body alone.
 */
export function postJsonRequest(body: unknown, token?: string): RequestInit {
  return {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token === undefined
        ? {}
        : { authorization: bearerAuthorization(token) }),
    },
    body: JSON.stringify(body),
  }
}
