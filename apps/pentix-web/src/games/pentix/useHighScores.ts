/**
 * The one high-score read of the right panel. The panel asks for a read when it
 * becomes visible or when the checkbox changes; an older answer never replaces
 * a newer one.
 */
import { useRef, useState } from 'react'

import {
  configuredServerOrigin,
  highScoreEndpoint,
  type HighScoreListType,
} from '../../api/endpoint.ts'
import { fetchHighScores, type HighScoreRow } from '../../api/highScores.ts'
import { clientLogger } from '../../logging/clientLogger.ts'

/** The state of the newest read. */
export type HighScoreReadState = 'idle' | 'loading' | 'ready' | 'failed'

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
  const [state, setState] = useState<HighScoreReadState>('idle')
  const [rows, setRows] = useState<readonly HighScoreRow[]>([])
  const newestReadId = useRef(0)

  function read(showAiScores: boolean): void {
    const type = highScoreListType(showAiScores)
    const endpoint = highScoreEndpoint(configuredServerOrigin(), type)
    newestReadId.current += 1
    const readId = newestReadId.current
    setState('loading')

    void fetchHighScores(fetch, endpoint, type)
      .then((answer) => {
        if (newestReadId.current !== readId) {
          return
        }

        setRows(answer)
        setState('ready')
      })
      .catch(() => {
        if (newestReadId.current !== readId) {
          return
        }

        setState('failed')
        clientLogger.warn('High scores load failed', { endpoint })
      })
  }

  return { state, rows, read }
}
