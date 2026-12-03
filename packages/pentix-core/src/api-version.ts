/**
 * The single owner of the PentixServer API version.
 *
 * Every route path of the server, every endpoint path of the browser client,
 * and every route key is built through `versionedPath`, and the OpenAPI
 * document reads its version from this module.
 */

/** The current major API version. */
export const API_VERSION = '1'

/** The major-version path prefix that every API endpoint carries. */
export const API_BASE_PATH: `/v${typeof API_VERSION}` = `/v${API_VERSION}`

/** The version the OpenAPI document reports in its `info.version` field. */
export const API_DOCUMENT_VERSION = `${API_VERSION}.0.0`

/**
 * Prefixes one API path with the current major version, such as `/v1/users`.
 * The literal path type flows into the result, so a route key and a route path
 * derive from the same value.
 */
export function versionedPath<P extends string>(
  path: P,
): `/v${typeof API_VERSION}${P}` {
  return `${API_BASE_PATH}${path}` as `/v${typeof API_VERSION}${P}`
}
