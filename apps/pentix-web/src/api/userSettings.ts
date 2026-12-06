/**
 * The settings calls of the page: one read that hydrates a signed-in player and
 * one replace that writes the full document. Every call answers a value, so a
 * caller shows the server message instead of a thrown error.
 */
import type { UserSettings } from '#pentix/core'

import { UNAVAILABLE_MESSAGE, bearerAuthorization } from './request.ts'

/** The outcome of one settings call that can fail. */
export type UserSettingsResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly status: number; readonly message: string }

/** One `fetch` call as the settings code needs it. A test passes a stub. */
export type UserSettingsFetch = typeof fetch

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

/** Reads one `{ settings }` answer, rejecting a value outside a JSON object. */
async function readSettingsBody(
  response: Response,
): Promise<UserSettingsResult<UserSettings>> {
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

  const settings =
    typeof body === 'object' && body !== null && 'settings' in body
      ? (body as { readonly settings?: unknown }).settings
      : undefined

  if (
    settings === null ||
    typeof settings !== 'object' ||
    Array.isArray(settings)
  ) {
    return {
      ok: false,
      status: response.status,
      message: INVALID_SETTINGS_BODY_MESSAGE,
    }
  }

  return { ok: true, value: settings as UserSettings }
}

/** Reads the settings document of one signed-in user. */
export async function readUserSettings(
  fetchImpl: UserSettingsFetch,
  endpoint: string,
  token: string,
): Promise<UserSettingsResult<UserSettings>> {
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
): Promise<UserSettingsResult<UserSettings>> {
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
