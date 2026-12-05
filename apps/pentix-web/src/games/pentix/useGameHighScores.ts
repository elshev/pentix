/**
 * The one game high-score read of the dialog. A read starts when a row opens; an
 * older answer never replaces a newer one. The dialog caches both user types and
 * filters them locally, so its `AI` checkbox starts no read.
 */
import { useRef } from 'react'

import {
  configuredServerOrigin,
  gameHighScoreEndpoint,
} from '../../api/endpoint.ts'
import {
  fetchGameHighScores,
  type GameHighScoreAnswer,
  type HighScoreRow,
} from '../../api/highScores.ts'
import {
  EMPTY_SCORE_ROWS,
  GAME_SCORE_READ_TYPE,
} from './highScoreRows.ts'
import { GAME_LOADING_MESSAGE } from './scoreStateTexts.ts'
import {
  scoreAnswerRequest,
  useScoreRead,
  type ScoreReadState,
} from './useScoreRead.ts'

/** The rows of the last good read, the newest state, and the read starter. */
export interface GameHighScoreRead {
  readonly state: ScoreReadState
  readonly rows: readonly HighScoreRow[]
  /** The game of the newest good answer, or `undefined` before one arrives. */
  readonly gameId: string | undefined
  /** Starts one read of the game that the session id names. */
  read(sessionId: string): void
}

/**
 * Reads one game's list on demand. A new session id clears the previous answer,
 * so the dialog never shows one game's rows under another game's title.
 */
export function useGameHighScores(): GameHighScoreRead {
  const scoreRead = useScoreRead<GameHighScoreAnswer>({
    loadingMessage: GAME_LOADING_MESSAGE,
  })
  const targetSessionId = useRef<string | undefined>(undefined)

  function read(sessionId: string): void {
    if (targetSessionId.current !== sessionId) {
      targetSessionId.current = sessionId
      scoreRead.clear()
    }

    const endpoint = gameHighScoreEndpoint(
      configuredServerOrigin(),
      sessionId,
      GAME_SCORE_READ_TYPE,
    )
    scoreRead.read(
      scoreAnswerRequest(
        () => fetchGameHighScores(fetch, endpoint, GAME_SCORE_READ_TYPE),
        'Game high scores load failed',
        { endpoint, sessionId },
      ),
    )
  }

  return {
    state: scoreRead.state,
    rows: scoreRead.answer?.rows ?? EMPTY_SCORE_ROWS,
    gameId: scoreRead.answer?.gameId,
    read,
  }
}
