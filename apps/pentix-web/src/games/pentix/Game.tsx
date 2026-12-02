/** Pentix game screen wiring the board, HUD, controls, settings, and game loop. */
import { utcDateFromMillis, utcMillisNow } from '#pentix/core'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'

import type { HighScoreRow } from '../../api/highScores.ts'
import {
  createGameReducer,
  createInitialState,
  isDemoCycleOver,
  mainBoardName,
  PLAYER_NAME,
  type GameDependencies,
} from '../../engine/gameReducer.ts'
import { clientLogger } from '../../logging/clientLogger.ts'
import { BoardView } from './BoardView.tsx'
import { Controls } from './Controls.tsx'
import { Hud } from './Hud.tsx'
import { RightPanel, type RightPanelId } from './RightPanel.tsx'
import { Settings } from './Settings.tsx'
import { GameHighScoreDialog } from './GameHighScoreDialog.tsx'
import { showsCurrentPlayerRow } from './highScoreRows.ts'
import { useDemoController } from './useDemoController.ts'
import { useDemoRestart } from './useDemoRestart.ts'
import { useGameEventLog } from './useGameEventLog.ts'
import { useGameHighScores } from './useGameHighScores.ts'
import { useGameLoop } from './useGameLoop.ts'
import { useGameOverCooldown } from './useGameOverCooldown.ts'
import { useHighScores } from './useHighScores.ts'
import { useKeyboardControls } from './useKeyboardControls.ts'
import { useSessionImport } from './useSessionImport.ts'

interface OverlayProps {
  readonly title: string
  readonly label: string
  readonly onClick: () => void
}

function Overlay({ title, label, onClick }: OverlayProps) {
  return (
    <div className="overlay__card">
      <p className="overlay__title">{title}</p>
      <button type="button" className="overlay__button" onClick={onClick}>
        {label}
      </button>
    </div>
  )
}

/** What the shell hands the game: the player identity and the way in. */
export interface GameProps {
  /** The signed-in user name. Absent while the page is a guest. */
  readonly playerName?: string
  /** The bearer token of the signed-in player. Absent for a guest. */
  readonly token?: string
  /** Opens the login dialog from the game-over screen. */
  readonly onLoginRequired: () => void
  /** Drops a token that the server refuses. */
  readonly onAuthRejected: () => void
}

function defaultCreateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${utcMillisNow().toString(36)}-${Math.random().toString(36).slice(2)}`
}

export function Game({
  playerName,
  token,
  onLoginRequired,
  onAuthRejected,
}: GameProps) {
  const dependencies = useMemo<GameDependencies>(() => ({ createId: defaultCreateId }), [])
  const reducer = useMemo(() => createGameReducer(dependencies), [dependencies])
  const [state, dispatch] = useReducer(reducer, dependencies, (deps) =>
    createInitialState(deps),
  )

  const {
    phase,
    gameOverReady,
    settings,
    gravityEpoch,
    mainEngineId,
    session,
    demoBoards,
    playerLog,
  } = state
  const level = session.statistics.level
  const name = mainBoardName(state)
  // A demo board can trade places with the main board only while the attract
  // demo (or its finished board) owns the main board.
  const canSwapBoards = phase === 'demo' || phase === 'demo-over'

  // The pieces statistics popup pauses whatever is running: a player game is put
  // into the paused phase (the paused overlay is suppressed while the popup is
  // open) and the attract demo simply stops advancing. Closing resumes only a
  // game this popup paused.
  const [statsOpen, setStatsOpen] = useState(false)
  const resumeOnClose = useRef(false)

  // The high-score list is bounded by the board column height, so only the list
  // scrolls. The measured value lands on `--board-height` for the CSS rule.
  const layoutRef = useRef<HTMLDivElement>(null)
  const columnRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const layout = layoutRef.current
    const column = columnRef.current
    if (layout === null || column === null) {
      return undefined
    }

    const observer = new ResizeObserver(() => {
      layout.style.setProperty(
        '--board-height',
        `${column.getBoundingClientRect().height}px`,
      )
    })
    observer.observe(column)

    return () => {
      observer.disconnect()
      layout.style.removeProperty('--board-height')
    }
  }, [])

  // The right column shows one panel at a time. The rail keeps its timers behind
  // the table, and the high-score read runs only while the table is selected.
  const [rightPanel, setRightPanel] = useState<RightPanelId>('demo-boards')
  const [showAiScores, setShowAiScores] = useState(false)
  const scores = useHighScores()

  // The game dialog reads the best results of the game that owns one stored row.
  // Its AI checkbox shares the panel value, so the two surfaces never disagree.
  const [gameScoresRow, setGameScoresRow] = useState<HighScoreRow | undefined>(
    undefined,
  )
  const [gameScoresTrigger, setGameScoresTrigger] =
    useState<HTMLButtonElement | null>(null)
  const gameScores = useGameHighScores()

  // The running player joins the table as one row, and the current score places
  // it. A finished game drops the row, because the import then stores the
  // session under its own server id. The name is the signed-in user, or the
  // guest name while the page holds no token.
  const currentPlayerRow: HighScoreRow | undefined =
    playerLog.pieces.length > 0 && showsCurrentPlayerRow(phase)
      ? {
          sessionId: session.id,
          name: playerName ?? PLAYER_NAME,
          score: session.statistics.score,
          achievedAt: utcDateFromMillis(utcMillisNow()),
          type: 'human',
        }
      : undefined

  function selectPanel(next: RightPanelId) {
    if (next === rightPanel) {
      return
    }
    setRightPanel(next)
    clientLogger.debug('Right panel changed', { panel: next })
    if (next === 'high-scores') {
      scores.read(showAiScores)
    }
  }

  function changeShowAiScores(next: boolean) {
    if (next === showAiScores) {
      return
    }
    setShowAiScores(next)
    clientLogger.debug('AI scores shown', { ai: next })
    if (rightPanel === 'high-scores') {
      scores.read(next)
    }
    if (gameScoresRow !== undefined) {
      gameScores.read(gameScoresRow.sessionId, next)
    }
  }

  function openGameScores(
    row: HighScoreRow,
    trigger: HTMLButtonElement,
  ): void {
    setGameScoresTrigger(trigger)
    setGameScoresRow(row)
    gameScores.read(row.sessionId, showAiScores)
  }

  function closeGameScores(): void {
    setGameScoresRow(undefined)
  }

  function toggleStats() {
    if (statsOpen) {
      setStatsOpen(false)
      clientLogger.debug('Statistics closed', { phase })
      if (resumeOnClose.current) {
        resumeOnClose.current = false
        dispatch({ type: 'resume' })
      }
      return
    }
    setStatsOpen(true)
    clientLogger.debug('Statistics opened', { phase })
    if (phase === 'playing') {
      resumeOnClose.current = true
      dispatch({ type: 'pause' })
    }
  }

  useGameEventLog(state)
  useGameLoop(phase === 'playing', level, gravityEpoch, () =>
    dispatch({ type: 'tick' }),
  )
  useDemoController(
    phase === 'demo' && !statsOpen,
    level,
    session,
    mainEngineId,
    dispatch,
  )
  useKeyboardControls(phase, dispatch)
  // A finished game sends its import, and a visible table reads again once the
  // row is stored, so the new score appears without a page reload. A guest sends
  // nothing, and a refused token returns the page to the guest header.
  useSessionImport(
    state,
    token,
    () => {
      if (rightPanel === 'high-scores') {
        scores.read(showAiScores)
      }
    },
    onAuthRejected,
  )
  useGameOverCooldown(phase === 'game-over' && !gameOverReady, dispatch)
  // The attract cycle restarts only once every board has ended, so a finished
  // main demo waits for the rail instead of starting a new demo beside it.
  useDemoRestart(isDemoCycleOver(state), dispatch)

  const label =
    phase === 'playing'
      ? 'Playing'
      : phase === 'paused'
        ? 'Paused'
        : phase === 'game-over'
          ? 'Game over'
          : 'Demo'

  return (
    <section className="game">
      <div className="game__layout" ref={layoutRef}>
        <div className="game__column" ref={columnRef}>
          <Hud
            name={name}
            statistics={session.statistics}
            nextPieceKey={session.nextPieceKey}
            showNextPiece={settings.showNextPiece}
            statsOpen={statsOpen}
            onToggleStats={toggleStats}
          />
          <div className="game__stage">
            <BoardView session={session} />
            {phase === 'paused' && !statsOpen && (
              <div className="overlay">
                <Overlay
                  title="Paused"
                  label="Resume"
                  onClick={() => dispatch({ type: 'resume' })}
                />
              </div>
            )}
            {phase === 'game-over' && (
              <div className="overlay overlay--soft">
                <div className="overlay__card">
                  <p className="overlay__title">Game over</p>
                  <div className="overlay__actions">
                    <button
                      type="button"
                      className="overlay__button"
                      title="Play again (Enter)"
                      disabled={!gameOverReady}
                      onClick={() => dispatch({ type: 'restart' })}
                    >
                      Play again
                    </button>
                    <button
                      type="button"
                      className="overlay__button overlay__button--secondary"
                      title="Demo (Space)"
                      disabled={!gameOverReady}
                      onClick={() => dispatch({ type: 'demo' })}
                    >
                      Demo
                    </button>
                  </div>
                  {token === undefined && (
                    <div className="overlay__signin">
                      <p className="overlay__hint">Sign in to save your score</p>
                      <button
                        type="button"
                        className="overlay__button overlay__button--secondary"
                        onClick={onLoginRequired}
                      >
                        Log in
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
            {phase === 'demo' && (
              <p className="demo-badge">Demo — press Space to play</p>
            )}
            {phase === 'demo-over' && (
              <p className="demo-badge">
                Demo over — press Space for the next demo
              </p>
            )}
          </div>
          <div className="game__bottom">
            <Controls phase={phase} level={level} dispatch={dispatch} />
            <Settings settings={settings} dispatch={dispatch} />
          </div>
          <p className="status-line" aria-live="polite">
            {label}
          </p>
        </div>
        {/* The right column offers the demo-board rail or the high-score table.
            Both bodies stay mounted, so the rail keeps playing while hidden. */}
        <RightPanel
          panel={rightPanel}
          onSelectPanel={selectPanel}
          demoBoards={demoBoards}
          dispatch={dispatch}
          canSwap={canSwapBoards}
          scores={scores}
          currentRow={currentPlayerRow}
          showAiScores={showAiScores}
          onShowAiScoresChange={changeShowAiScores}
          onOpenGameScores={openGameScores}
        />
      </div>
      {gameScoresRow === undefined ? null : (
        <GameHighScoreDialog
          scores={gameScores}
          returnFocusTo={gameScoresTrigger}
          showAiScores={showAiScores}
          onShowAiScoresChange={changeShowAiScores}
          onClose={closeGameScores}
        />
      )}
    </section>
  )
}