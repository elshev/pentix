/**
 * The one authentication state of the page. It restores a stored token once at
 * start, signs a player in, and signs a player out.
 *
 * A `401` answer deletes the token, because the server holds no session for it.
 * A network failure keeps the token, because one offline start must not end a
 * two-year session.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  readAuthSession,
  revokeAuthSession,
  submitCredentials,
  type AuthUser,
} from '../api/auth.ts'
import {
  authLoginEndpoint,
  authLogoutEndpoint,
  authRegisterEndpoint,
  authSessionEndpoint,
  configuredServerOrigin,
} from '../api/endpoint.ts'
import { isUnavailableStatus } from '../api/request.ts'
import { clientLogger } from '../logging/clientLogger.ts'
import type { AuthFormMode } from './authForm.ts'
import {
  browserTokenStorage,
  clearStoredAuthUser,
  clearStoredToken,
  readStoredAuthUser,
  readStoredToken,
  storeAuthUser,
  storeToken,
} from './authStore.ts'

/** The two forms of the authentication dialog. */
export type AuthMode = AuthFormMode

/** The state of the page: no token, a token under check, or a signed-in player. */
export type AuthStatus = 'guest' | 'restoring' | 'signed-in'

/** One render of the authentication state. */
export interface AuthState {
  readonly status: AuthStatus
  readonly token?: string
  readonly user?: AuthUser
}

/** What one page gets from `useAuth`. */
export interface AuthController {
  readonly state: AuthState
  readonly busy: boolean
  readonly error?: string
  /** Sends one register or login request and answers whether it succeeded. */
  logIn(mode: AuthMode, name: string, password: string): Promise<boolean>
  /** Revokes the token, deletes it, and shows the guest header. */
  logOut(): Promise<void>
  /** Deletes the token after a `401` and shows the guest header. */
  rejectToken(): void
  /** Clears the message of the last failed attempt. */
  clearError(): void
}

/** The state of a page that holds no token. */
const GUEST_STATE: AuthState = Object.freeze({ status: 'guest' })

/** Reads the state that one stored token produces at page start. */
function initialState(): AuthState {
  const token = readStoredToken(browserTokenStorage())

  return token === undefined
    ? GUEST_STATE
    : Object.freeze({ status: 'restoring', token })
}

/** Builds the one authentication controller of the page. */
export function useAuth(): AuthController {
  const storage = useMemo(() => browserTokenStorage(), [])
  const [state, setState] = useState<AuthState>(initialState)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(undefined)
  const restored = useRef(false)
  /** Drops a token that the server refuses, so the page plays as a guest. */
  const rejectStoredSession = useCallback(() => {
    clearStoredToken(storage)
    clearStoredAuthUser(storage)
    setState(GUEST_STATE)
    clientLogger.info('Signed out', { reason: 'token rejected' })
  }, [storage])

  // One session read at start. A stored token that the server refuses leaves the
  // page a guest, and the token is gone before the first paint of the header.
  useEffect(() => {
    if (restored.current) {
      return
    }
    restored.current = true

    const token = state.token
    if (token === undefined) {
      return
    }

    void readAuthSession(
      fetch,
      authSessionEndpoint(configuredServerOrigin()),
      token,
    ).then(async (result) => {
      if (result.ok) {
        await storeAuthUser(
          storage,
          token,
          result.value.user,
          result.value.expiresAt,
        )
        setState(
          Object.freeze({ status: 'signed-in', token, user: result.value.user }),
        )
        clientLogger.info('Auth session restored', {
          userId: result.value.user.id,
        })
        return
      }

      if (result.status === 401) {
        rejectStoredSession()
        return
      }

      if (isUnavailableStatus(result.status)) {
        const cachedUser = await readStoredAuthUser(storage, token)
        if (cachedUser !== undefined) {
          setState(
            Object.freeze({ status: 'signed-in', token, user: cachedUser }),
          )
          clientLogger.warn('Auth session restored from cache', {
            userId: cachedUser.id,
            status: result.status,
          })
          return
        }
      }

      setState(GUEST_STATE)
      clientLogger.warn('Auth session check failed', { status: result.status })
    })
  }, [state.token, storage, rejectStoredSession])

  const logIn = useCallback(
    async (mode: AuthMode, name: string, password: string) => {
      setBusy(true)
      setError(undefined)

      const origin = configuredServerOrigin()
      const endpoint =
        mode === 'register'
          ? authRegisterEndpoint(origin)
          : authLoginEndpoint(origin)
      const result = await submitCredentials(
        fetch,
        endpoint,
        name,
        password,
      )

      setBusy(false)
      if (!result.ok) {
        setError(result.message)
        return false
      }

      storeToken(storage, result.value.token)
      await storeAuthUser(
        storage,
        result.value.token,
        result.value.user,
        result.value.expiresAt,
      )
      setState(
        Object.freeze({
          status: 'signed-in',
          token: result.value.token,
          user: result.value.user,
        }),
      )
      clientLogger.info('Signed in', { userId: result.value.user.id })

      return true
    },
    [storage],
  )

  const logOut = useCallback(async () => {
    const token = state.token
    setBusy(true)

    if (token !== undefined) {
      await revokeAuthSession(
        fetch,
        authLogoutEndpoint(configuredServerOrigin()),
        token,
      )
    }

    clearStoredToken(storage)
    clearStoredAuthUser(storage)
    setState(GUEST_STATE)
    setBusy(false)
    clientLogger.info('Signed out')
  }, [state.token, storage])

  const rejectToken = rejectStoredSession

  const clearError = useCallback(() => {
    setError(undefined)
  }, [])

  return { state, busy, error, logIn, logOut, rejectToken, clearError }
}
