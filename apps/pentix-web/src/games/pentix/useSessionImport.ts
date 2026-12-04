/**
 * Sends one finished player session to the server under the player token. The
 * call runs once per session id at `game-over`, and a failure only writes one
 * warning. A successful store calls `onImported`, so a visible high-score table
 * can read again. A `401` calls `onRejected`, so the page drops the token.
 *
 * A replay names its stored game, so the server lands the session on that game
 * and applies the replacement rule.
 */
import { useEffect, useRef } from 'react'

import { configuredServerOrigin, sessionImportEndpoint } from '../../api/endpoint.ts'
import {
  buildSessionImportBody,
  importSession,
  SessionImportFailure,
} from '../../api/sessionImport.ts'
import type { GameState } from '../../engine/gameReducer.ts'
import { clientLogger } from '../../logging/clientLogger.ts'

/**
 * Watches the phase, the session id, the token, and the replay value. A player
 * session that reaches `game-over` sends one import. A guest, a demo, and a demo
 * board send none.
 */
export function useSessionImport(
  state: GameState,
  token: string | undefined,
  onImported?: () => void,
  onRejected?: () => void,
): void {
  const sentSessionId = useRef<string | undefined>(undefined)
  const importedCallback = useRef(onImported)
  const rejectedCallback = useRef(onRejected)
  const { phase, session, playerLog, game, replay } = state

  useEffect(() => {
    importedCallback.current = onImported
    rejectedCallback.current = onRejected
  }, [onImported, onRejected])

  useEffect(() => {
    if (token === undefined) {
      return
    }
    if (phase !== 'game-over' || sentSessionId.current === session.id) {
      return
    }
    if (playerLog.pieces.length === 0) {
      return
    }

    sentSessionId.current = session.id
    const endpoint = sessionImportEndpoint(configuredServerOrigin())
    void importSession(
      fetch,
      endpoint,
      buildSessionImportBody(
        game,
        playerLog,
        replay === undefined ? {} : { gameId: replay.gameId },
      ),
      token,
    )
      .then((answer) => {
        if (answer.stored) {
          importedCallback.current?.()
        }
      })
      .catch((error: unknown) => {
        if (error instanceof SessionImportFailure && error.status === 401) {
          rejectedCallback.current?.()
        }

        clientLogger.warn('Session import failed', { endpoint })
      })
  }, [phase, session.id, playerLog, game, replay, token])
}

