/** Pure keyboard-key-to-action mapping per game phase (framework-free). */
import type { GameAction, GamePhase } from './gameReducer.ts'
import { isPausePhase } from './phases.ts'

const DIGIT_PATTERN = /^[0-9]$/

/** The two values that a space key reports. */
const SPACE_KEYS: ReadonlySet<string> = new Set([' ', 'Spacebar'])

/** One game action per letter key, in either case. */
const LETTER_ACTION_BY_KEY: Readonly<Record<string, GameAction>> = Object.freeze({
  z: { type: 'rotate' },
  q: { type: 'toggleRotateDirection' },
  n: { type: 'toggleNextPiece' },
  p: { type: 'togglePause' },
  r: { type: 'restart' },
})

/** The elements that own their own text and a caret. */
const TEXT_ENTRY_TAGS: ReadonlySet<string> = new Set([
  'INPUT',
  'TEXTAREA',
  'SELECT',
])

/**
 * True when a key event lands in a field that owns its own text. The game
 * listener ignores such an event, so a digit, a letter, or a space reaches the
 * field instead of the game.
 */
export function isTextEntryTarget(
  tagName: string,
  isContentEditable: boolean,
): boolean {
  return isContentEditable || TEXT_ENTRY_TAGS.has(tagName.toUpperCase())
}

/**
 * Maps a keyboard event `key` plus the current phase to a game action.
 * Pure and framework-free so it can be unit tested without React.
 */
export function mapKeyToAction(
  key: string,
  phase: GamePhase,
): GameAction | undefined {
  const canStart =
    phase === 'demo' ||
    phase === 'demo-paused' ||
    phase === 'demo-over' ||
    phase === 'game-over'
  const playing = phase === 'playing'

  if (key === 'Enter' && canStart) {
    return { type: 'start' }
  }

  // Control toggles pause and resume for a player game and the attract demo.
  if (key === 'Control') {
    if (phase === 'playing' || phase === 'demo' || isPausePhase(phase)) {
      return { type: 'togglePause' }
    }
    return undefined
  }

  // Space resumes a paused game, so the hard drop and the demo keys below never
  // see that press.
  if (SPACE_KEYS.has(key) && isPausePhase(phase)) {
    return { type: 'resume' }
  }

  // Space starts a player game from the demo, asks for the next demo from a
  // finished one, re-enters the demo after a game over, and hard-drops while
  // playing. A finished demo otherwise waits for the whole board set to end, so
  // Space is the way to skip straight to the next cycle.
  if (SPACE_KEYS.has(key)) {
    if (phase === 'demo') {
      return { type: 'start' }
    }
    if (phase === 'demo-over' || phase === 'game-over') {
      return { type: 'demo' }
    }
    return { type: 'drop' }
  }

  // Digits pick the starting level before a game. While playing, numeric keys
  // drive movement (7 left, 9 right) and rotation (5 or 8).
  if (DIGIT_PATTERN.test(key)) {
    if (!playing) {
      return { type: 'setStartingLevel', level: Number(key) }
    }
    switch (key) {
      case '5':
      case '8':
        return { type: 'rotate' }
      case '7':
        return { type: 'move', direction: 'left' }
      case '9':
        return { type: 'move', direction: 'right' }
      default:
        return undefined
    }
  }

  const letterAction = LETTER_ACTION_BY_KEY[key.toLowerCase()]
  if (letterAction !== undefined) {
    return letterAction
  }

  switch (key) {
    case 'ArrowLeft':
      return { type: 'move', direction: 'left' }
    case 'ArrowRight':
      return { type: 'move', direction: 'right' }
    case 'ArrowUp':
      return { type: 'rotate' }
    case '+':
    case '=':
      return { type: 'increaseLevel' }
    case '-':
    case '_':
      return { type: 'decreaseLevel' }
    default:
      return undefined
  }
}

/** What the game listener does with one keydown. */
export interface GameKeyDecision {
  /** True when the listener swallows the key, so the page keeps its place. */
  readonly swallow: boolean
  /** The action to dispatch, or `undefined` when the key starts nothing. */
  readonly action?: GameAction
}

/** The facts that the listener needs about one keydown. */
export interface GameKeyContext {
  /** True when the key landed in a field that owns its own text. */
  readonly textEntry: boolean
  /** False while a pending replay start owns the board stage. */
  readonly enabled: boolean
  /** True while a modal view is open, so the modal keeps every key. */
  readonly modalOpen: boolean
  /** True for the auto-repeat events of a held key. */
  readonly repeat?: boolean
}

/**
 * Decides one keydown for the game listener. A modal view keeps every key. A
 * text field keeps its own keys. A key that the mapping knows is always
 * swallowed, so the page never scrolls under the board. A pending replay start
 * blocks the action itself, so Space and Enter start nothing while the countdown
 * runs. A repeated pause key toggles nothing, so a held Control key pauses once.
 */
export function readGameKey(
  key: string,
  phase: GamePhase,
  context: GameKeyContext,
): GameKeyDecision {
  if (context.modalOpen) {
    return { swallow: false }
  }

  if (context.textEntry) {
    return { swallow: false }
  }

  const action = mapKeyToAction(key, phase)
  if (action === undefined) {
    return { swallow: false }
  }

  if (context.repeat === true && action.type === 'togglePause') {
    return { swallow: true }
  }

  return context.enabled ? { swallow: true, action } : { swallow: true }
}
