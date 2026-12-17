/**
 * The one session and demo action vocabulary.
 *
 * A session log records one character per action, and the demo planner emits the
 * same characters without the tick. This module owns both alphabets, so the
 * replay, the compact-log expansion, and the demo playback read one definition.
 * It imports nothing, which keeps the modules that need the alphabet free of a
 * cycle.
 */

/**
 * The recorded session action alphabet. Each entry maps an operation to its
 * single-character code:
 *
 * - `T` – tick (a gravity step where the active piece may settle)
 * - `L` – move the active piece left
 * - `R` – move the active piece right
 * - `C` – rotate the active piece clockwise
 * - `A` – rotate the active piece anticlockwise (counterclockwise)
 * - `H` – hard drop the active piece to its lowest position
 *
 * Soft drop is intentionally not represented and must not appear in a log.
 */
export const SESSION_ACTIONS = Object.freeze({
  tick: 'T',
  left: 'L',
  right: 'R',
  clockwise: 'C',
  anticlockwise: 'A',
  hardDrop: 'H',
} as const)

/** A single recorded session action code. */
export type SessionAction =
  (typeof SESSION_ACTIONS)[keyof typeof SESSION_ACTIONS]

/** Every valid session action code, in no particular order. */
export const SESSION_ACTION_CODES: readonly SessionAction[] = Object.freeze(
  Object.values(SESSION_ACTIONS),
)

/** A single demo action code: any session action except the tick. */
export type DemoAction = Exclude<
  SessionAction,
  (typeof SESSION_ACTIONS)['tick']
>

/** The demo action codes, derived from the one session action vocabulary. */
export const DEMO_ACTION_CODES = Object.freeze({
  left: SESSION_ACTIONS.left,
  right: SESSION_ACTIONS.right,
  clockwise: SESSION_ACTIONS.clockwise,
  anticlockwise: SESSION_ACTIONS.anticlockwise,
  hardDrop: SESSION_ACTIONS.hardDrop,
} satisfies Record<string, DemoAction>)

/**
 * The one action a demo may take after its hard drop: the code that follows `H`
 * in a `DemoActionLog`. It moves the piece one column or rotates it in place.
 */
export type DemoLastTickAction =
  | (typeof DEMO_ACTION_CODES)['left']
  | (typeof DEMO_ACTION_CODES)['right']
  | (typeof DEMO_ACTION_CODES)['clockwise']
  | (typeof DEMO_ACTION_CODES)['anticlockwise']

const DEMO_ACTION_VALUES: ReadonlySet<string> = new Set(
  Object.values(DEMO_ACTION_CODES),
)

/** True when `code` is one of the demo's action codes. */
export function isDemoAction(code: string): code is DemoAction {
  return DEMO_ACTION_VALUES.has(code)
}

/** True when `code` is a legal last-tick action: `L`, `R`, `C`, or `A`. */
export function isDemoLastTickAction(code: string): code is DemoLastTickAction {
  return (
    code === DEMO_ACTION_CODES.left ||
    code === DEMO_ACTION_CODES.right ||
    code === DEMO_ACTION_CODES.clockwise ||
    code === DEMO_ACTION_CODES.anticlockwise
  )
}
