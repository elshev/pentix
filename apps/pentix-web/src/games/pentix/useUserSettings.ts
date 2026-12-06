/**
 * The one settings request of the page. A signed-in player reads its document
 * once per identity, then every change replaces the full document. A guest
 * holds no document and sends nothing.
 */
import type { UserSettings } from '#pentix/core'
import { useCallback, useEffect, useRef, useState } from 'react'

import { configuredServerOrigin, userSettingsEndpoint } from '../../api/endpoint.ts'
import {
  readUserSettings,
  writeUserSettings,
} from '../../api/userSettings.ts'
import { clientLogger } from '../../logging/clientLogger.ts'

/** The state of the one settings read of the page. */
export type UserSettingsState = 'guest' | 'loading' | 'ready' | 'error'

/** One settled answer, kept beside the identity that asked for it. */
type LoadedSettings =
  | {
      readonly identity: string
      readonly state: 'ready'
      readonly settings: UserSettings
    }
  | {
      readonly identity: string
      readonly state: 'error'
    }

/** What one page gets from `useUserSettings`. */
export interface UserSettingsController {
  readonly state: UserSettingsState
  /** The stored document of the current identity, present only when ready. */
  readonly settings?: UserSettings
  /** Replaces the document of the current signed-in player. */
  save(settings: UserSettings): void
}

export interface UseUserSettingsOptions {
  /** The bearer token of the signed-in player. Absent for a guest. */
  readonly token?: string
  /** The signed-in user id. Absent for a guest. */
  readonly userId?: string
  /** Drops a token that the server refuses. */
  readonly onAuthRejected: () => void
}

export function useUserSettings(
  options: UseUserSettingsOptions,
): UserSettingsController {
  const { token, userId, onAuthRejected } = options
  const [loaded, setLoaded] = useState<LoadedSettings | undefined>(undefined)
  const newestReadId = useRef(0)
  const identity =
    token === undefined || userId === undefined ? 'guest' : `user:${userId}`
  const state: UserSettingsState =
    identity === 'guest'
      ? 'guest'
      : loaded?.identity !== identity
        ? 'loading'
        : loaded.state
  const settings =
    loaded !== undefined &&
    loaded.identity === identity &&
    loaded.state === 'ready'
      ? loaded.settings
      : undefined

  useEffect(() => {
    newestReadId.current += 1
    const readId = newestReadId.current
    const readToken = token
    const readUserId = userId

    if (readToken === undefined || readUserId === undefined) {
      return
    }

    const readIdentity = `user:${readUserId}`
    const endpoint = userSettingsEndpoint(
      configuredServerOrigin(),
      readUserId,
    )

    void readUserSettings(fetch, endpoint, readToken).then((result) => {
      if (newestReadId.current !== readId) {
        return
      }

      if (result.ok) {
        setLoaded({
          identity: readIdentity,
          state: 'ready',
          settings: result.value,
        })
        clientLogger.debug('User settings loaded', { userId: readUserId })
        return
      }

      if (result.status === 401) {
        onAuthRejected()
        return
      }

      setLoaded({ identity: readIdentity, state: 'error' })
      clientLogger.warn('User settings load failed', {
        userId: readUserId,
        status: result.status,
      })
    })
  }, [token, userId, onAuthRejected])

  const save = useCallback(
    (next: UserSettings): void => {
      if (state !== 'ready' || token === undefined || userId === undefined) {
        return
      }

      const endpoint = userSettingsEndpoint(configuredServerOrigin(), userId)
      void writeUserSettings(fetch, endpoint, token, next).then((result) => {
        if (result.ok) {
          return
        }

        if (result.status === 401) {
          onAuthRejected()
          return
        }

        clientLogger.warn('User settings save failed', {
          userId,
          status: result.status,
        })
      })
    },
    [state, token, userId, onAuthRejected],
  )

  return { state, settings, save }
}
