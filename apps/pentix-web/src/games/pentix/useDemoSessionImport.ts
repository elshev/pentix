/**
 * Sends the finished session of each demo board to the server while the board
 * set replays a stored game. The body names the game, the engine, and the seed
 * column of that board, so the server replays it, lands it on that game, and
 * applies the same replacement rule that it applies to the player.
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
 * Watches the replay value and the demo boards. A finished rail session sends
 * one import, and a board that finishes outside a replay sends none.
 */
export function useDemoSessionImport(
  state: GameState,
  onImported?: () => void,
): void {
  const sentSessionIds = useRef(new Set<string>())
  const importedCallback = useRef(onImported)
  const { replay, game, demoBoards } = state

  useEffect(() => {
    importedCallback.current = onImported
  }, [onImported])

  useEffect(() => {
    if (replay === undefined) {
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
          gameId: replay.gameId,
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
  }, [replay, game, demoBoards])
}
