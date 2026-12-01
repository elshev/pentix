/**
 * The one stored authentication token of the page. `localStorage` keeps it
 * across a reload, a tab close, and a browser restart, so a player stays signed
 * in while the token lives.
 *
 * Every function takes the storage, so a test passes a stub. A browser without
 * `localStorage` holds no token and plays as a guest.
 */
import { AUTH_TOKEN_PATTERN } from '#pentix/core'

/** The key of the one stored token. */
export const AUTH_TOKEN_STORAGE_KEY = 'pentix.auth.token'

/** The part of `Storage` that this module reads and writes. */
export interface TokenStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** Returns the browser storage, or `undefined` when the page has none. */
export function browserTokenStorage(): TokenStorage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

/** Returns the stored token, or `undefined` when it is absent or malformed. */
export function readStoredToken(
  storage: TokenStorage | undefined,
): string | undefined {
  if (storage === undefined) {
    return undefined
  }

  try {
    const token = storage.getItem(AUTH_TOKEN_STORAGE_KEY)
    return token !== null && AUTH_TOKEN_PATTERN.test(token) ? token : undefined
  } catch {
    return undefined
  }
}

/** Stores one token. A storage that refuses the write leaves the page a guest. */
export function storeToken(
  storage: TokenStorage | undefined,
  token: string,
): void {
  try {
    storage?.setItem(AUTH_TOKEN_STORAGE_KEY, token)
  } catch {
    // A full or blocked storage keeps the session for this page only.
  }
}

/** Deletes the stored token. */
export function clearStoredToken(storage: TokenStorage | undefined): void {
  try {
    storage?.removeItem(AUTH_TOKEN_STORAGE_KEY)
  } catch {
    // A storage that refuses the delete holds no value that this page reads.
  }
}
