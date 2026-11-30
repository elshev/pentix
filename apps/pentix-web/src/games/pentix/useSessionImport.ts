/**
 * Sends one finished player session to the server. The call runs once per
 * session id at `game-over`, and a failure only writes one warning. A successful
 * import calls `onImported`, so a visible high-score table can read again.
 */
import { useEffect, useRef } from 'react'

import { configuredServerOrigin, sessionImportEndpoint } from '../../api/endpoint.ts'
import {
  buildSessionImportBody,
  importSession,
} from '../../api/sessionImport.ts'
import {
  PLAYER_NAME,
  type GameState,
} from '../../engine/gameReducer.ts'
import { clientLogger } from '../../logging/clientLogger.ts'

/**
 * Watches the phase and the session id. A player session that reaches
 * `game-over` sends one import; a demo, a demo board, and a repeat render send
 * none.
 */
export function useSessionImport(
  state: GameState,
  onImported?: () => void,
): void {
  const sentSessionId = useRef<string | undefined>(undefined)
  const importedCallback = useRef(onImported)
  const { phase, session, playerLog, game } = state

  useEffect(() => {
    importedCallback.current = onImported
  }, [onImported])

  useEffect(() => {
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
      buildSessionImportBody(game, playerLog, PLAYER_NAME),
    )
      .then(() => {
        importedCallback.current?.()
      })
      .catch(() => {
        clientLogger.warn('Session import failed', { endpoint })
      })
  }, [phase, session.id, playerLog, game])
}
