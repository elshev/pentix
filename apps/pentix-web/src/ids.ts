/**
 * The one identifier builder of the browser client. The page uses it for a game
 * and a session id, and the logger uses it for a correlation id.
 */
import { utcMillisNow } from '#pentix/core'

/**
 * Returns a fresh identifier. `crypto.randomUUID` answers when the page holds
 * it, and a time-based value answers on a page that does not.
 */
export function createClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }

  return `${utcMillisNow().toString(36)}-${Math.random().toString(36).slice(2)}`
}
