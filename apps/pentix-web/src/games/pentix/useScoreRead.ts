/**
 * One score read: the newest-answer guard, the loading state, the optional
 * overlay, the last good answer, and the request of one read. The panel and the
 * game dialog build their own endpoint on top of it.
 */
import type { LogContext } from '#pentix/core'
import { useEffect, useRef, useState } from 'react'

import { beginLoading } from '../../loading/loadingStore.ts'
import { clientLogger } from '../../logging/clientLogger.ts'

/** The state of the newest score read, shared by the panel and the dialog. */
export type ScoreReadState = 'idle' | 'loading' | 'ready' | 'failed'

/**
 * The one request shape of a score read: the answer, and the warning of a
 * failure. The panel and the game dialog build their own endpoint on top of it.
 */
export interface ScoreReadRequest<T> {
  readonly fetchAnswer: () => Promise<T>
  readonly onFailure: () => void
}

/** Builds the request of one score answer. */
export function scoreAnswerRequest<T>(
  fetchAnswer: () => Promise<T>,
  failureMessage: string,
  context: LogContext,
): ScoreReadRequest<T> {
  return {
    fetchAnswer,
    onFailure: () => clientLogger.warn(failureMessage, context),
  }
}

/** The newest state, the last good answer, and the read controls. */
export interface ScoreRead<T> {
  readonly state: ScoreReadState
  readonly answer: T | undefined
  read(request: ScoreReadRequest<T>): void
  clear(): void
}

export interface ScoreReadOptions {
  /** The overlay message, or `undefined` for a read with no overlay. */
  readonly loadingMessage?: string
}

export function useScoreRead<T>(
  options: ScoreReadOptions = {},
): ScoreRead<T> {
  const [state, setState] = useState<ScoreReadState>('idle')
  const [answer, setAnswer] = useState<T | undefined>(undefined)
  const newestReadId = useRef(0)
  const loadingStops = useRef(new Map<number, () => void>())

  useEffect(() => {
    const stops = loadingStops.current

    return () => {
      for (const stop of stops.values()) {
        stop()
      }
      stops.clear()
    }
  }, [])

  function beginRead(): number {
    newestReadId.current += 1

    return newestReadId.current
  }

  function isNewest(readId: number): boolean {
    return newestReadId.current === readId
  }

  function read(request: ScoreReadRequest<T>): void {
    const readId = beginRead()
    setState('loading')
    const stopLoading =
      options.loadingMessage === undefined
        ? undefined
        : beginLoading(options.loadingMessage)
    if (stopLoading !== undefined) {
      loadingStops.current.set(readId, stopLoading)
    }

    void request
      .fetchAnswer()
      .then((value) => {
        if (!isNewest(readId)) {
          return
        }

        setAnswer(value)
        setState('ready')
      })
      .catch(() => {
        request.onFailure()
        if (!isNewest(readId)) {
          return
        }

        setState('failed')
      })
      .finally(() => {
        stopLoading?.()
        loadingStops.current.delete(readId)
      })
  }

  function clear(): void {
    beginRead()
    setAnswer(undefined)
    setState('idle')
  }

  return { state, answer, read, clear }
}
