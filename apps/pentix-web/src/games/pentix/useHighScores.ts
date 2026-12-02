/**
 * The one high-score read of the right panel. The panel asks for a read when it
 * becomes visible or when the checkbox changes; an older answer never replaces
 * a newer one.
 */
import {
  configuredServerOrigin,
  highScoreEndpoint,
  type HighScoreListType,
} from '../../api/endpoint.ts'
import { fetchHighScores, type HighScoreRow } from '../../api/highScores.ts'
import { clientLogger } from '../../logging/clientLogger.ts'
import {
  EMPTY_SCORE_ROWS,
  type ScoreReadState,
} from './highScoreRows.ts'
import { useScoreRead } from './useScoreRead.ts'

/** The state of the newest read. */
export type HighScoreReadState = ScoreReadState

/** The rows of the last good read, the newest state, and the read starter. */
export interface HighScoreRead {
  readonly state: HighScoreReadState
  readonly rows: readonly HighScoreRow[]
  /** Starts one read of the table set that the checkbox names. */
  read(showAiScores: boolean): void
}

/** The table set that the checkbox names. */
export function highScoreListType(showAiScores: boolean): HighScoreListType {
  return showAiScores ? 'both' : 'human'
}

/**
 * Reads the list on demand. The rows of the last good read stay until a newer
 * read succeeds, so a failure never empties the table.
 */
export function useHighScores(): HighScoreRead {
  const scoreRead = useScoreRead<readonly HighScoreRow[]>()

  function read(showAiScores: boolean): void {
    const type = highScoreListType(showAiScores)
    const endpoint = highScoreEndpoint(configuredServerOrigin(), type)
    scoreRead.read({
      fetchAnswer: () => fetchHighScores(fetch, endpoint, type),
      onFailure: () =>
        clientLogger.warn('High scores load failed', { endpoint }),
    })
  }

  return {
    state: scoreRead.state,
    rows: scoreRead.answer ?? EMPTY_SCORE_ROWS,
    read,
  }
}
