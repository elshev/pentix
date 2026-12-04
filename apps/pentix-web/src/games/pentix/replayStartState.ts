/**
 * The replay start state that the overlay shows. It is one pure value of the
 * read state and the countdown, so it needs no React runtime.
 */
import type { ReplayTarget } from '../../api/replayTarget.ts'

/** The state of one pending replay start, as the overlay shows it. */
export type ReplayStartState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'countdown'
      readonly target: ReplayTarget
      readonly value: number
    }
  | { readonly status: 'failed' }

/**
 * Returns the overlay state of one read and one countdown value. A countdown
 * value wins over the read state, because the read already answered.
 */
export function replayStartState(
  readState: string,
  target: ReplayTarget | undefined,
  value: number,
): ReplayStartState | undefined {
  if (value > 0 && target !== undefined) {
    return { status: 'countdown', target, value }
  }
  if (readState === 'loading') {
    return { status: 'loading' }
  }
  if (readState === 'failed') {
    return { status: 'failed' }
  }

  return undefined
}
