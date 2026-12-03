/**
 * The one high-score read of the right panel. The panel asks for a read when it
 * becomes visible or when the checkbox changes; an older answer never replaces
 * a newer one.
 */
import {
  configuredServerOrigin,
  highScoreEndpoint,
  highScoreListType,
} from '../../api/endpoint.ts'
import { fetchHighScores, type HighScoreRow } from '../../api/highScores.ts'
import {
  EMPTY_SCORE_ROWS,
} from './highScoreRows.ts'
import {
  scoreAnswerRequest,
  useScoreRead,
  type ScoreReadState,
} from './useScoreRead.ts'

/** The rows of the last good read, the newest state, and the read starter. */
export interface HighScoreRead {
  readonly state: ScoreReadState
  readonly rows: readonly HighScoreRow[]
  /** Starts one read of the table set that the checkbox names. */
  read(showAiScores: boolean): void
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
    scoreRead.read(
      scoreAnswerRequest(
        () => fetchHighScores(fetch, endpoint, type),
        'High scores load failed',
        { endpoint },
      ),
    )
  }

  return {
    state: scoreRead.state,
    rows: scoreRead.answer ?? EMPTY_SCORE_ROWS,
    read,
  }
}
