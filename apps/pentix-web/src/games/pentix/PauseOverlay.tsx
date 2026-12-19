/** The pause card: title, Resume, the hotkey hint, the admin board, and replay controls. */
import type { PentixGame, PentixGameSession } from '#pentix/core'
import { useEffect, useMemo, useState } from 'react'

import {
  buildAiTaskText,
  buildCopyStateText,
} from '../../engine/demoCopy.ts'
import {
  createDemoReplayView,
  replayControlTargets,
  type DemoReplay,
} from '../../engine/demoReplay.ts'
import type { GamePhase } from '../../engine/gameReducer.ts'
import { PHASE_LABELS } from '../../engine/phases.ts'
import { BoardView } from './BoardView.tsx'

interface PauseOverlayProps {
  readonly phase: GamePhase
  /** The main board's frozen session. */
  readonly session: PentixGameSession
  /** The name of the main board's occupant. */
  readonly boardName: string
  /** The game whose piece sequence the demo replay uses. */
  readonly game: PentixGame
  /** The main attract demo's applied-step record, when it runs. */
  readonly demoReplay?: DemoReplay
  /** True for an admin user, who sees the main board in the card. */
  readonly isAdmin?: boolean
  readonly onResume: () => void
}

type ReplayControlKey =
  | 'backAction'
  | 'backPiece'
  | 'forwardAction'
  | 'forwardPiece'

interface ReplayControl {
  readonly key: ReplayControlKey
  readonly label: string
  readonly name: string
}

const REPLAY_CONTROLS: readonly ReplayControl[] = Object.freeze([
  { key: 'backAction', label: '<', name: 'Back one action' },
  { key: 'backPiece', label: '<<', name: 'Back one piece' },
  { key: 'forwardAction', label: '>', name: 'Forward one action' },
  { key: 'forwardPiece', label: '>>', name: 'Forward one piece' },
])

function copyToClipboard(text: string): void {
  void navigator.clipboard?.writeText(text).catch(() => undefined)
}

/**
 * Covers the board stage while a player game or the attract demo is paused.
 * In a demo pause, an admin sees the replay board, four step controls, and the
 * two copy buttons. The cursor changes only this view and records no action.
 */
export function PauseOverlay({
  phase,
  session,
  boardName,
  game,
  demoReplay,
  isAdmin = false,
  onResume,
}: PauseOverlayProps) {
  const title = phase === 'demo-paused' ? 'Demo paused' : 'Paused'
  const view = useMemo(
    () =>
      demoReplay === undefined
        ? undefined
        : createDemoReplayView(demoReplay, game),
    [demoReplay, game],
  )
  const [cursor, setCursor] = useState(view?.totalSteps ?? 0)
  const totalSteps = view?.totalSteps ?? 0
  // A changed record resets the cursor to its live end.
  useEffect(() => {
    setCursor(totalSteps)
  }, [totalSteps])
  const replayBoard =
    isAdmin && phase === 'demo-paused' && view !== undefined && demoReplay !== undefined
  const boardSession =
    replayBoard && view !== undefined ? view.sessionAt(cursor) : session
  const targets =
    replayBoard && demoReplay !== undefined
      ? replayControlTargets(cursor, demoReplay)
      : undefined
  const copyTexts = useMemo(() => {
    if (!replayBoard || demoReplay === undefined || view === undefined) {
      return undefined
    }
    return {
      state: buildCopyStateText(demoReplay, view, cursor),
      task: buildAiTaskText(demoReplay, view, cursor),
    }
  }, [replayBoard, demoReplay, view, cursor])
  const copyStateText = copyTexts?.state
  const aiTaskText = copyTexts?.task

  return (
    <div className="overlay">
      <div className="overlay__card overlay__card--pause">
        <p className="overlay__title">{title}</p>
        <button
          type="button"
          className="overlay__button"
          title="Resume (Space)"
          onClick={onResume}
        >
          Resume
        </button>
        <p className="pause-overlay__hint">Space resumes · Ctrl pauses</p>
        {isAdmin ? (
          <div
            className="pause-overlay__board"
            role="img"
            aria-label={`${boardName} ${PHASE_LABELS[phase]}`}
          >
            <BoardView session={boardSession} compact />
          </div>
        ) : null}
        {targets === undefined ? null : (
          <div
            className="pause-overlay__controls"
            role="group"
            aria-label="Demo replay controls"
          >
            {REPLAY_CONTROLS.map((control) => {
              const target = targets[control.key]
              return (
                <button
                  key={control.key}
                  type="button"
                  className="pause-overlay__control"
                  aria-label={control.name}
                  title={control.name}
                  disabled={target === undefined}
                  onClick={() => {
                    if (target !== undefined) {
                      setCursor(target)
                    }
                  }}
                >
                  {control.label}
                </button>
              )
            })}
          </div>
        )}
        {copyStateText === undefined ? null : (
          <div
            className="pause-overlay__copy"
            role="group"
            aria-label="Demo analysis copy"
          >
            <button
              type="button"
              className="pause-overlay__control"
              aria-label="Copy state"
              title="Copy state"
              onClick={() => copyToClipboard(copyStateText)}
            >
              Copy state
            </button>
            <button
              type="button"
              className="pause-overlay__control"
              aria-label="Copy AI task"
              title={
                aiTaskText === undefined
                  ? 'The piece has not locked yet.'
                  : 'Copy AI task'
              }
              disabled={aiTaskText === undefined}
              onClick={() => {
                if (aiTaskText !== undefined) {
                  copyToClipboard(aiTaskText)
                }
              }}
            >
              Copy AI task
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
