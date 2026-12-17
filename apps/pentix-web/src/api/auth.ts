/**
 * The authentication calls of the page: the credential submit of register and
 * login, the read that restores a stored token, and the revoke of one session.
 * Every call answers a value, so a caller shows the server message instead of a
 * thrown error.
 */
import type { UserType } from '#pentix/core'

import {
  UNAVAILABLE_MESSAGE,
  bearerAuthorization,
  postJsonRequest,
} from './request.ts'

/** One retained user as the authentication answers carry it. */
export interface AuthUser {
  readonly id: string
  readonly name: string
  readonly type: UserType
  readonly engineId?: string
  readonly isAdmin: boolean
}

/** The register and login answer. */
export interface AuthSessionView {
  readonly token: string
  readonly expiresAt: string
  readonly user: AuthUser
}

/** The current-session answer, which carries no token value. */
export interface AuthSessionInfo {
  readonly expiresAt: string
  readonly user: AuthUser
}

/** The outcome of one authentication call that can fail. */
export type AuthResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly status: number; readonly message: string }

/** One `fetch` call as the authentication code needs it. A test passes a stub. */
export type AuthFetch = typeof fetch

/** Answers the one failed call that never reached the server. */
function unreachable(): AuthResult<never> {
  return { ok: false, status: 0, message: UNAVAILABLE_MESSAGE }
}

/** Reads the `{ message }` envelope of one failed answer. */
async function readFailure(
  response: Response,
): Promise<AuthResult<never>> {
  let message = UNAVAILABLE_MESSAGE

  try {
    const body = (await response.json()) as { readonly message?: unknown }
    if (typeof body.message === 'string' && body.message.length > 0) {
      message = body.message
    }
  } catch {
    // A body outside the envelope keeps the default message.
  }

  return { ok: false, status: response.status, message }
}

/**
 * Sends one credential body to the register or the login endpoint. The endpoint
 * decides which operation runs, so the page holds one submit for both forms.
 */
export async function submitCredentials(
  fetchImpl: AuthFetch,
  endpoint: string,
  name: string,
  password: string,
): Promise<AuthResult<AuthSessionView>> {
  let response: Response

  try {
    response = await fetchImpl(endpoint, postJsonRequest({ name, password }))
  } catch {
    return unreachable()
  }

  if (!response.ok) {
    return readFailure(response)
  }

  return { ok: true, value: (await response.json()) as AuthSessionView }
}

/** Reads the user of one stored token. */
export async function readAuthSession(
  fetchImpl: AuthFetch,
  endpoint: string,
  token: string,
): Promise<AuthResult<AuthSessionInfo>> {
  let response: Response

  try {
    response = await fetchImpl(endpoint, {
      headers: { authorization: bearerAuthorization(token) },
    })
  } catch {
    return unreachable()
  }

  if (!response.ok) {
    return readFailure(response)
  }

  return { ok: true, value: (await response.json()) as AuthSessionInfo }
}

/** Revokes one authentication session. Any answer is final for the page. */
export async function revokeAuthSession(
  fetchImpl: AuthFetch,
  endpoint: string,
  token: string,
): Promise<boolean> {
  try {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { authorization: bearerAuthorization(token) },
    })

    return response.ok
  } catch {
    return false
  }
}

