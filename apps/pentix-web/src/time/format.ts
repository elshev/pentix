/**
 * Formats one UTC date string as the local wall clock of the browser.
 *
 * A view calls `formatLocalDateTime` at render only. A date that crosses state,
 * storage, or the network stays a UTC date string, so it cannot keep the zone
 * of an earlier render.
 */
import { formatUtcDateInZone } from '#pentix/core'

/** The display format that a caller gets when it names none. */
export const DEFAULT_LOCAL_DATE_FORMAT = 'yyyy-LL-dd HH:mm'

/** The day-only display format of a table cell. */
export const LOCAL_DATE_FORMAT = 'yyyy-LL-dd'

/** Returns the browser zone that decides every displayed wall clock. */
export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

/**
 * Returns the wall clock of one UTC date string in the browser zone and
 * locale. A value outside the UTC date form answers the input unchanged, so a
 * view never throws on a bad date.
 */
export function formatLocalDateTime(
  utcDate: string,
  format: string = DEFAULT_LOCAL_DATE_FORMAT,
): string {
  const value = formatUtcDateInZone(utcDate, {
    timeZone: browserTimeZone(),
    locale: navigator.language,
    format,
  })

  return value ?? utcDate
}
