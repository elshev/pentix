/**
 * The replay start of one stored row: the read of its game, then one countdown
 * that gives the player time to prepare. The read and the countdown show as one
 * overlay, and the game starts when the countdown ends.
 *
 * The newest read wins. A second start replaces the pending one, and a cancel
 * starts nothing.
 */
import { useEffect, useRef, useState } from 'react'

import {
  configuredServerOrigin,
  replayTargetEndpoint,
} from '../../api/endpoint.ts'
import {
  fetchReplayTarget,
  type ReplayTarget,
} from '../../api/replayTarget.ts'
import {
  REPLAY_COUNTDOWN_FROM,
  REPLAY_COUNTDOWN_STEP_MS,
} from '../../engine/gameReducer.ts'
import { scoreAnswerRequest, useScoreRead } from './useScoreRead.ts'
import {
  replayStartState,
  type ReplayStartState,
} from './replayStartState.ts'

/** The pending start, its starter, and its cancel. */
export interface ReplayStart {
  /** The pending start, or `undefined` when no start runs. */
  readonly state: ReplayStartState | undefined
  /** Starts one replay of the row of that session id. */
  start(sessionId: string): void
  /** Ends the pending start and starts no game. */
  cancel(): void
}

/**
 * Reads one replay target and counts down to the start. `onStart` runs once per
 * start, when the countdown leaves `1`.
 *
 * The countdown begins in the answer callback, so no effect sets state, and the
 * step effect depends on the value alone, so a render of the game behind the
 * overlay never restarts the timer.
 */
export function useReplayStart(
  onStart: (target: ReplayTarget) => void,
): ReplayStart {
  const read = useScoreRead<ReplayTarget>()
  const [value, setValue] = useState(0)
  const [countdownTarget, setCountdownTarget] = useState<
    ReplayTarget | undefined
  >(undefined)
  const startToken = useRef(0)
  const startCallback = useRef(onStart)
  const clearRead = useRef(read.clear)

  useEffect(() => {
    startCallback.current = onStart
    clearRead.current = read.clear
  }, [onStart, read.clear])

  useEffect(() => {
    if (value === 0) {
      return undefined
    }

    const timer = window.setTimeout(() => {
      if (value > 1) {
        setValue(value - 1)
        return
      }

      setValue(0)
      setCountdownTarget(undefined)
      if (countdownTarget !== undefined) {
        startCallback.current(countdownTarget)
        clearRead.current()
      }
    }, REPLAY_COUNTDOWN_STEP_MS)

    return () => window.clearTimeout(timer)
  }, [value, countdownTarget])

  function start(sessionId: string): void {
    setValue(0)
    setCountdownTarget(undefined)
    startToken.current += 1
    const token = startToken.current
    const endpoint = replayTargetEndpoint(
      configuredServerOrigin(),
      sessionId,
    )
    read.read(
      scoreAnswerRequest(
        async () => {
          const target = await fetchReplayTarget(fetch, endpoint)
          // Only the newest start counts a target down, so an answer that a
          // cancel or a later start overtook changes nothing.
          if (startToken.current === token) {
            setCountdownTarget(target)
            setValue(REPLAY_COUNTDOWN_FROM)
          }

          return target
        },
        'Replay load failed',
        { endpoint, sessionId },
      ),
    )
  }

  function cancel(): void {
    startToken.current += 1
    setCountdownTarget(undefined)
    setValue(0)
    read.clear()
  }

  return {
    state: replayStartState(read.state, countdownTarget, value),
    start,
    cancel,
  }
}

