/**
 * The phase of a game, and the three questions that a view, a hook, and the
 * reducer ask of it. The module imports no React value, so a view can test a
 * phase without the reducer.
 */
export type GamePhase =
  | 'demo'
  | 'demo-paused'
  | 'demo-over'
  | 'playing'
  | 'paused'
  | 'game-over'

/** True while a player session owns the main board. */
export function isPlayerPhase(phase: GamePhase): boolean {
  return phase === 'playing' || phase === 'paused'
}

/**
 * True while the attract demo (running, paused, or its finished board) owns the
 * main board.
 */
export function isDemoPhase(phase: GamePhase): boolean {
  return phase === 'demo' || phase === 'demo-paused' || phase === 'demo-over'
}

/** True while gravity and input may advance the main board. */
export function isActivePhase(phase: GamePhase): boolean {
  return phase === 'playing' || phase === 'demo'
}

/** True while the pause overlay belongs on the stage. */
export function isPausePhase(phase: GamePhase): boolean {
  return phase === 'paused' || phase === 'demo-paused'
}

/** The status line that the game screen shows for one phase. */
export const PHASE_LABELS: Readonly<Record<GamePhase, string>> = Object.freeze({
  demo: 'Demo',
  'demo-paused': 'Demo paused',
  'demo-over': 'Demo',
  playing: 'Playing',
  paused: 'Paused',
  'game-over': 'Game over',
})
