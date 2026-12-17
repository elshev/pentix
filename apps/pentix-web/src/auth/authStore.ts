/**
 * The one stored authentication token of the page. `localStorage` keeps it
 * across a reload, a tab close, and a browser restart, so a player stays signed
 * in while the token lives.
 *
 * Every function takes the storage, so a test passes a stub. A browser without
 * `localStorage` holds no token and plays as a guest.
 */
import {
  AUTH_TOKEN_PATTERN,
  isUserType,
  isUtcDate,
  millisFromUtcDate,
  utcMillisNow,
} from '#pentix/core'

import type { AuthUser } from '../api/auth.ts'

/** The key of the one stored token. */
export const AUTH_TOKEN_STORAGE_KEY = 'pentix.auth.token'

/** The key of the last confirmed user profile. */
export const AUTH_PROFILE_STORAGE_KEY = 'pentix.auth.profile'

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

/** Reads one user value, accepting only the fields of `AuthUser`. */
function authUserOf(value: unknown): AuthUser | undefined {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return undefined
  }

  const user = value as {
    readonly id?: unknown
    readonly name?: unknown
    readonly type?: unknown
    readonly engineId?: unknown
    readonly isAdmin?: unknown
  }

  if (
    typeof user.id !== 'string' ||
    user.id.length === 0 ||
    typeof user.name !== 'string' ||
    user.name.length === 0 ||
    !isUserType(user.type) ||
    (user.engineId !== undefined && typeof user.engineId !== 'string') ||
    (user.isAdmin !== undefined && typeof user.isAdmin !== 'boolean')
  ) {
    return undefined
  }

  return Object.freeze({
    id: user.id,
    name: user.name,
    type: user.type,
    ...(user.engineId === undefined ? {} : { engineId: user.engineId }),
    isAdmin: user.isAdmin === true,
  })
}

/**
 * Returns a non-reversible marker of one token. The stored profile needs the
 * marker, not the token, because the token already lives in its own key.
 * A browser without Web Crypto stores no profile, so an offline start stays off.
 */
async function tokenFingerprint(token: string): Promise<string | undefined> {
  const subtle = globalThis.crypto?.subtle
  if (subtle === undefined) {
    return undefined
  }

  try {
    const digest = await subtle.digest(
      'SHA-256',
      new TextEncoder().encode(token),
    )
    return [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('')
  } catch {
    return undefined
  }
}

/**
 * Returns the last confirmed profile of one token, or `undefined` when the
 * profile belongs to another token, holds another shape, or has expired.
 */
export async function readStoredAuthUser(
  storage: TokenStorage | undefined,
  token: string,
  now: number = utcMillisNow(),
): Promise<AuthUser | undefined> {
  if (storage === undefined) {
    return undefined
  }

  const fingerprint = await tokenFingerprint(token)
  if (fingerprint === undefined) {
    return undefined
  }

  let value: unknown

  try {
    const text = storage.getItem(AUTH_PROFILE_STORAGE_KEY)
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
    readonly fingerprint?: unknown
    readonly user?: unknown
    readonly expiresAt?: unknown
  }
  if (entry.fingerprint !== fingerprint) {
    return undefined
  }

  if (typeof entry.expiresAt !== 'string' || !isUtcDate(entry.expiresAt)) {
    return undefined
  }

  const expiresAt = millisFromUtcDate(entry.expiresAt)
  if (expiresAt === undefined || expiresAt <= now) {
    return undefined
  }

  return authUserOf(entry.user)
}

/** Stores the last confirmed profile of one token. */
export async function storeAuthUser(
  storage: TokenStorage | undefined,
  token: string,
  user: AuthUser,
  expiresAt: string,
): Promise<void> {
  if (!isUtcDate(expiresAt)) {
    return
  }

  const fingerprint = await tokenFingerprint(token)
  if (fingerprint === undefined) {
    return
  }

  try {
    storage?.setItem(
      AUTH_PROFILE_STORAGE_KEY,
      JSON.stringify({ fingerprint, user, expiresAt }),
    )
  } catch {
    // A full or blocked storage keeps the identity for this page only.
  }
}

/** Deletes the stored profile. */
export function clearStoredAuthUser(
  storage: TokenStorage | undefined,
): void {
  try {
    storage?.removeItem(AUTH_PROFILE_STORAGE_KEY)
  } catch {
    // A storage that refuses the delete holds no value that this page reads.
  }
}
