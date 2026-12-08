/**
 * The settings calls of the page: one read that hydrates a signed-in player and
 * one replace that writes the full document. Every call answers a value, so a
 * caller shows the server message instead of a thrown error.
 */
import {
  isUtcDate,
  type UserSettings,
  type UserSettingsSnapshot,
} from '#pentix/core'

import {
  UNAVAILABLE_MESSAGE,
  bearerAuthorization,
  isUnavailableStatus,
} from './request.ts'

/** The outcome of one settings call that can fail. */
export type UserSettingsResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly status: number; readonly message: string }

/** One `fetch` call as the settings code needs it. A test passes a stub. */
export type UserSettingsFetch = typeof fetch

/**
 * Answers the cached snapshot for a failed read that means the server is
 * unavailable. Any other failure, including `401` and `403`, answers
 * `undefined`, so a server decision never turns into a cached success.
 */
export function cachedSettingsFallback(
  result: UserSettingsResult<UserSettingsSnapshot>,
  cached: UserSettingsSnapshot | undefined,
): UserSettingsSnapshot | undefined {
  return !result.ok && isUnavailableStatus(result.status) ? cached : undefined
}

const INVALID_SETTINGS_BODY_MESSAGE =
  'PentixServer returned an invalid settings document.'

/** Answers the one failed call that never reached the server. */
function unreachable(): UserSettingsResult<never> {
  return { ok: false, status: 0, message: UNAVAILABLE_MESSAGE }
}

/** Reads the `{ message }` envelope of one failed answer. */
async function readFailure(
  response: Response,
): Promise<UserSettingsResult<never>> {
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

/** Reads one `{ settings, updated }` answer, rejecting any other shape. */
async function readSettingsBody(
  response: Response,
): Promise<UserSettingsResult<UserSettingsSnapshot>> {
  let body: unknown

  try {
    body = await response.json()
  } catch {
    return {
      ok: false,
      status: response.status,
      message: INVALID_SETTINGS_BODY_MESSAGE,
    }
  }

  const envelope =
    typeof body === 'object' && body !== null
      ? (body as { readonly settings?: unknown; readonly updated?: unknown })
      : undefined
  const settings = envelope?.settings
  const updated = envelope?.updated

  if (
    settings === null ||
    typeof settings !== 'object' ||
    Array.isArray(settings) ||
    (updated !== null &&
      (typeof updated !== 'string' || !isUtcDate(updated)))
  ) {
    return {
      ok: false,
      status: response.status,
      message: INVALID_SETTINGS_BODY_MESSAGE,
    }
  }

  return {
    ok: true,
    value: Object.freeze({
      settings: settings as UserSettings,
      updated,
    }),
  }
}

/** Reads the settings document of one signed-in user. */
export async function readUserSettings(
  fetchImpl: UserSettingsFetch,
  endpoint: string,
  token: string,
): Promise<UserSettingsResult<UserSettingsSnapshot>> {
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

  return readSettingsBody(response)
}

/** Replaces the settings document of one signed-in user. */
export async function writeUserSettings(
  fetchImpl: UserSettingsFetch,
  endpoint: string,
  token: string,
  settings: UserSettings,
): Promise<UserSettingsResult<UserSettingsSnapshot>> {
  let response: Response

  try {
    response = await fetchImpl(endpoint, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: bearerAuthorization(token),
      },
      body: JSON.stringify({ settings }),
    })
  } catch {
    return unreachable()
  }

  if (!response.ok) {
    return readFailure(response)
  }

  return readSettingsBody(response)
}
