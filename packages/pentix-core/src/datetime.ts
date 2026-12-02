/**
 * One UTC date form and every conversion of it.
 *
 * A stored date and a transmitted date use one fixed-width UTC form, so two
 * validated values compare as instants with a plain string compare. `luxon`
 * holds the zone in the value, so a conversion cannot read the machine zone.
 * No other module in the repository reads or builds a local wall clock.
 */
import { DateTime } from 'luxon'

/** The zone that every conversion passes to `luxon`. */
export const UTC_ZONE = 'utc'

/**
 * The UTC date form `YYYY-MM-DDTHH:mm:ss.sssZ`: `24` characters with
 * milliseconds and a `Z` suffix. A value of another form has no zone, so the
 * module rejects it before it reaches a parser.
 */
export const UTC_DATE_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

/** The display format that a caller gets when it names none. */
const DEFAULT_DISPLAY_FORMAT = 'yyyy-LL-dd HH:mm'

/** One `Date` as the module reads it: an instant with no zone. */
function utcDateTimeOf(date: Date): DateTime {
  return DateTime.fromJSDate(date, { zone: UTC_ZONE })
}

/** Returns the UTC date string of one `DateTime`, or rejects with `label`. */
function utcDateOf(dateTime: DateTime, label: string): string {
  const value = dateTime.toISO()

  if (value === null) {
    throw new RangeError(`${label} has no UTC date string.`)
  }

  return value
}

/** True when one string holds the UTC date form. */
export function isUtcDate(value: string): boolean {
  return UTC_DATE_PATTERN.test(value)
}

/** Returns the UTC date string of one Unix millisecond count. */
export function utcDateFromMillis(milliseconds: number): string {
  return utcDateOf(
    DateTime.fromMillis(milliseconds, { zone: UTC_ZONE }),
    `Millisecond count ${milliseconds}`,
  )
}

/** Returns the UTC date string of one `Date` value. */
export function utcDateFromInstant(date: Date): string {
  return utcDateOf(utcDateTimeOf(date), `Date value ${String(date)}`)
}

/** Returns the current Unix millisecond count. */
export function utcMillisNow(): number {
  return DateTime.utc().toMillis()
}

/**
 * Returns the current instant as a `Date`. A `Date` holds no zone, so it is the
 * value that an injected clock carries across a service boundary.
 */
export function utcInstantNow(): Date {
  return DateTime.utc().toJSDate()
}

/**
 * Returns the Unix millisecond count of one UTC date string, or `undefined`
 * when the value holds another form.
 *
 * `UTC_DATE_PATTERN` pins the shape, so the parser reads only this form. It
 * still validates the fields, so `2026-13-45T10:00:00.000Z` answers
 * `undefined`.
 */
export function millisFromUtcDate(value: string): number | undefined {
  if (!isUtcDate(value)) {
    return undefined
  }

  const parsed = DateTime.fromISO(value, { zone: UTC_ZONE })
  return parsed.isValid ? parsed.toMillis() : undefined
}

/**
 * Orders two UTC date strings by their instant. The compare reads code units,
 * so it needs two values that hold the form: every field has a fixed width and
 * a fixed meaning.
 */
export function compareUtcDates(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** The wall clock that one caller wants for one UTC date string. */
export interface UtcDateFormatOptions {
  /** The zone of the displayed wall clock, for example `Europe/Saratov`. */
  readonly timeZone: string
  /** The locale of the format, for example `en-GB`. */
  readonly locale?: string
  /** A `luxon` format string. Defaults to `yyyy-LL-dd HH:mm`. */
  readonly format?: string
}

/**
 * Returns the wall clock of one UTC date string in the zone, locale, and
 * format of the options. A value outside the form, or a zone that `luxon`
 * cannot read, answers `undefined`.
 */
export function formatUtcDateInZone(
  value: string,
  options: UtcDateFormatOptions,
): string | undefined {
  const milliseconds = millisFromUtcDate(value)
  if (milliseconds === undefined) {
    return undefined
  }

  const zoned = DateTime.fromMillis(milliseconds, { zone: UTC_ZONE }).setZone(
    options.timeZone,
  )
  if (!zoned.isValid) {
    return undefined
  }

  const localized =
    options.locale === undefined ? zoned : zoned.setLocale(options.locale)

  return localized.toFormat(options.format ?? DEFAULT_DISPLAY_FORMAT)
}
