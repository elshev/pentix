/**
 * One rule for a string that must hold text.
 *
 * Every id, name, and engine id in `pentix-core` is trimmed before a value
 * keeps it. This module owns the rejection, so one message form covers them
 * all and each caller passes the label that names its field.
 */

/** Returns `value` trimmed, and rejects an empty result with `label`. */
export function requireNonEmptyText(value: string, label: string): string {
  const normalized = value.trim()
  if (normalized.length === 0) {
    throw new Error(`${label} must not be empty.`)
  }

  return normalized
}
