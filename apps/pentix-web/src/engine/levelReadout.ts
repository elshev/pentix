/** The one level text of the gameplay screen. */
import { formatLevelLabel } from '#pentix/core'

/**
 * The text of the level readout above the level buttons: `Level 9`, or
 * `Level 9.1` at an extra level. The fraction comes from `pentix-core`, so the
 * client keeps no second threshold table and joins no level text itself.
 */
export function levelReadout(level: number, extraLevel: number): string {
  return `Level ${formatLevelLabel(level, extraLevel)}`
}
