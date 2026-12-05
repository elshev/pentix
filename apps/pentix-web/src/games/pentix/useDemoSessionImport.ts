/**
 * Sends the finished session of each demo board to the server. The body names the
 * engine and the seed column of that board. When the board set replays a stored
 * game it also names the game, so the server lands the session on that game.
 * When the board set is a fresh player game it omits the game id, so the server
 * creates a game for that AI session.
 *
 * One board sends one import per session id. A failure writes one warning and
 * leaves every timer running.
 */
import { useEffect, useRef } from 'react'

import {
  configuredServerOrigin,
  sessionImportEndpoint,
} from '../../api/endpoint.ts'
import {
  buildSessionImportBody,
  importSession,
} from '../../api/sessionImport.ts'
import type { GameState } from '../../engine/gameReducer.ts'
import { clientLogger } from '../../logging/clientLogger.ts'

/**
 * Watches the board-set origin and the demo boards. A finished rail session of a
 * player board set sends one import; an attract demo sends none.
 */
export function useDemoSessionImport(
  state: GameState,
  onImported?: () => void,
): void {
  const sentSessionIds = useRef(new Set<string>())
  const importedCallback = useRef(onImported)
  const { replay, game, demoBoards, boardSetOrigin } = state

  useEffect(() => {
    importedCallback.current = onImported
  }, [onImported])

  useEffect(() => {
    if (boardSetOrigin !== 'player') {
      return
    }

    for (const board of demoBoards) {
      if (board.session.status !== 'game-over') {
        continue
      }
      if (sentSessionIds.current.has(board.session.id)) {
        continue
      }

      sentSessionIds.current.add(board.session.id)
      const endpoint = sessionImportEndpoint(configuredServerOrigin())
      void importSession(
        fetch,
        endpoint,
        buildSessionImportBody(game, board.log, {
          ...(replay === undefined ? {} : { gameId: replay.gameId }),
          engineId: board.engineId,
          seedColumn: board.seedColumn,
        }),
      )
        .then((answer) => {
          if (answer.stored) {
            importedCallback.current?.()
          }
        })
        .catch(() => {
          clientLogger.warn('Demo session import failed', {
            endpoint,
            boardId: board.id,
            engineId: board.engineId,
          })
        })
    }
  }, [boardSetOrigin, replay, game, demoBoards])
}
