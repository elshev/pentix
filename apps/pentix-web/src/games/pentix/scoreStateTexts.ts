/** The one state line of a score surface, with the texts of both surfaces. */
import type { ScoreReadState } from './useScoreRead.ts'

/** The three message lines one score surface shows. */
export interface ScoreStateTexts {
  readonly loading: string
  readonly empty: string
  readonly failed: string
}

/** Returns the one state line of a score table, or `undefined` for quiet. */
export function scoreStateLine(
  state: ScoreReadState,
  rowCount: number,
  texts: ScoreStateTexts,
): string | undefined {
  if (state === 'loading' && rowCount === 0) {
    return texts.loading
  }
  if (state === 'failed') {
    return texts.failed
  }
  if (state === 'ready' && rowCount === 0) {
    return texts.empty
  }

  return undefined
}

/** The three messages of the panel table. */
export const PANEL_STATE_TEXTS: ScoreStateTexts = Object.freeze({
  loading: 'Loading high scores…',
  empty: 'No scores yet.',
  failed: 'High scores are unavailable.',
})

/** The message that the game dialog read raises over the page. */
export const GAME_LOADING_MESSAGE = 'Loading game high scores…'

/** The three messages of the dialog table. */
export const GAME_STATE_TEXTS: ScoreStateTexts = Object.freeze({
  loading: GAME_LOADING_MESSAGE,
  empty: 'No scores yet.',
  failed: 'Game high scores are unavailable.',
})
