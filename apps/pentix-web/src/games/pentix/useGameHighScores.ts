/**
 * The one game high-score read of the dialog. A read starts when a row opens and
 * when its `AI` checkbox changes; an older answer never replaces a newer one.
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
import { clientLogger } from '../../logging/clientLogger.ts'
import {
  EMPTY_SCORE_ROWS,
  type ScoreReadState,
} from './highScoreRows.ts'
import { highScoreListType } from './useHighScores.ts'
import { useScoreRead } from './useScoreRead.ts'

/** The rows of the last good read, the newest state, and the read starter. */
export interface GameHighScoreRead {
  readonly state: ScoreReadState
  readonly rows: readonly HighScoreRow[]
  /** The game of the newest good answer, or `undefined` before one arrives. */
  readonly gameId: string | undefined
  /** Starts one read of the game that the session id names. */
  read(sessionId: string, showAiScores: boolean): void
}

/**
 * Reads one game's list on demand. A new session id clears the previous answer,
 * so the dialog never shows one game's rows under another game's title.
 */
export function useGameHighScores(): GameHighScoreRead {
  const scoreRead = useScoreRead<GameHighScoreAnswer>({
    loadingMessage: 'Loading game high scores…',
  })
  const targetSessionId = useRef<string | undefined>(undefined)

  function read(sessionId: string, showAiScores: boolean): void {
    if (targetSessionId.current !== sessionId) {
      targetSessionId.current = sessionId
      scoreRead.clear()
    }

    const type = highScoreListType(showAiScores)
    const endpoint = gameHighScoreEndpoint(
      configuredServerOrigin(),
      sessionId,
      type,
    )
    scoreRead.read({
      fetchAnswer: () => fetchGameHighScores(fetch, endpoint, type),
      onFailure: () =>
        clientLogger.warn('Game high scores load failed', {
          endpoint,
          sessionId,
        }),
    })
  }

  return {
    state: scoreRead.state,
    rows: scoreRead.answer?.rows ?? EMPTY_SCORE_ROWS,
    gameId: scoreRead.answer?.gameId,
    read,
  }
}
