/** Pentix game screen wiring the board, HUD, controls, settings, and game loop. */
import { DEFAULT_USER_SETTINGS, extraLevelForBlockCount, utcDateFromMillis, utcMillisNow, type DemoEngineId } from '#pentix/core'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'

import type { HighScoreRow } from '../../api/highScores.ts'
import {
  canSwapDemoBoard,
  createGameReducer,
  createInitialState,
  GAME_OVER_COOLDOWN_MS,
  isDemoCycleOver,
  mainBoardName,
  PLAYER_NAME,
  type GameAction,
  type GameDependencies,
} from '../../engine/gameReducer.ts'
import { isPausePhase, PHASE_LABELS } from '../../engine/phases.ts'
import {
  gameSettingsFromUserSettings,
  settingsSaveDecision,
  showAiScoresFromUserSettings,
  userSettingsFromGameSettings,
  type PendingSettingsHydration,
} from '../../engine/userSettings.ts'
import { createClientId } from '../../ids.ts'
import { clientLogger } from '../../logging/clientLogger.ts'
import { BoardView } from './BoardView.tsx'
import { Controls } from './Controls.tsx'
import { Hud } from './Hud.tsx'
import { DEFAULT_RIGHT_PANEL, type RightPanelId } from './rightPanel.ts'
import { RightPanel } from './RightPanel.tsx'
import { Settings } from './Settings.tsx'
import { GameHighScoreDialog } from './GameHighScoreDialog.tsx'
import { GameOverOverlay } from './GameOverOverlay.tsx'
import { PauseOverlay } from './PauseOverlay.tsx'
import { ReplayOverlay } from './ReplayOverlay.tsx'
import { SelectDemoEnginesDialog } from './SelectDemoEnginesDialog.tsx'
import {
  scoreActionsDisabled,
  showsCurrentPlayerRow,
} from './highScoreRows.ts'
import { useDemoController } from './useDemoController.ts'
import { useDemoSessionImport } from './useDemoSessionImport.ts'
import { useGameEventLog } from './useGameEventLog.ts'
import { useGameHighScores } from './useGameHighScores.ts'
import { useGameLoop } from './useGameLoop.ts'
import { useHighScores } from './useHighScores.ts'
import { useKeyboardControls } from './useKeyboardControls.ts'
import { useOneShotTimer } from './useOneShotTimer.ts'
import { useReplayStart } from './useReplayStart.ts'
import { useSessionImport } from './useSessionImport.ts'
import { useUserSettings } from './useUserSettings.ts'

/** The one action each timer fires. A module value keeps the timer stable. */
const GAME_OVER_COOLDOWN_ACTION: GameAction = Object.freeze({
  type: 'gameOverCooldownElapsed',
})

const DEMO_RESTART_ACTION: GameAction = Object.freeze({
  type: 'demoRestart',
})

/** What the shell hands the game: the player identity and the way in. */
export interface GameProps {
  /** The signed-in user name. Absent while the page is a guest. */
  readonly playerName?: string
  /** The signed-in user id. Absent while the page is a guest. */
  readonly playerId?: string
  /** The bearer token of the signed-in player. Absent for a guest. */
  readonly token?: string
  /** True while the page checks a stored token. */
  readonly restoring?: boolean
  /** True for an admin user, who sees the board in the pause overlay. */
  readonly isAdmin?: boolean
  /** Opens the login dialog from the game-over screen. */
  readonly onLoginRequired: () => void
  /** Drops a token that the server refuses. */
  readonly onAuthRejected: () => void
}

export function Game({
  playerName,
  playerId,
  token,
  restoring = false,
  isAdmin = false,
  onLoginRequired,
  onAuthRejected,
}: GameProps) {
  const dependencies = useMemo<GameDependencies>(
    () => ({ createId: createClientId }),
    [],
  )
  const reducer = useMemo(() => createGameReducer(dependencies), [dependencies])
  const [state, dispatch] = useReducer(reducer, dependencies, (deps) =>
    createInitialState(deps),
  )

  const {
    phase,
    gameOverReady,
    settings,
    gravityEpoch,
    game,
    mainEngineId,
    session,
    demoReplay,
    demoBoards,
    playerLog,
    replay,
  } = state
  const level = session.statistics.level
  const extraLevel = extraLevelForBlockCount(session.statistics.blocks)
  const name = mainBoardName(state)
  // A demo board can trade places with the main board only while the attract
  // demo (or its finished board) owns the main board, and a paused demo holds
  // both sessions under the frozen view.
  const canSwapBoards = canSwapDemoBoard(phase)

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
  // the table. A selection reads the table, and a stored import refreshes it even
  // while the rail shows.
  const [rightPanel, setRightPanel] = useState<RightPanelId>(DEFAULT_RIGHT_PANEL)
  const [aiChoice, setAiChoice] = useState<
    { readonly identity: string; readonly value: boolean } | undefined
  >(undefined)
  const scores = useHighScores()
  const playerSettings = useUserSettings({
    token,
    userId: playerId,
    onAuthRejected,
  })
  const playerSettingsState = playerSettings.state
  const savePlayerSettings = playerSettings.save
  const settingsIdentity =
    token === undefined || playerId === undefined
      ? 'guest'
      : `${token}:${playerId}`
  const storedShowAi =
    playerSettingsState === 'ready' && playerId !== undefined
      ? showAiScoresFromUserSettings(playerSettings.snapshot?.settings ?? {})
      : DEFAULT_USER_SETTINGS.highScores.showAi
  const showAiScores =
    aiChoice?.identity === settingsIdentity ? aiChoice.value : storedShowAi
  // A dialog toggle changes the shared value without a list read, so the hidden
  // panel catches up once when the dialog closes.
  const panelScoresStale = useRef(false)
  // One hydration per identity: a guest, or one signed-in user.
  const hydratedIdentity = useRef<string | null>(null)
  // The exact values that hydration applied. The save effect skips them, so a
  // fresh page never writes defaults over the stored document.
  const pendingHydration = useRef<PendingSettingsHydration | undefined>(
    undefined,
  )

  // The first paint reads the table once the settings state settles, so a stored
  // AI choice reaches the first request. A later login hydrates and reads again.
  useEffect(() => {
    if (restoring || playerSettingsState === 'loading') {
      return
    }

    const signedIn =
      playerSettingsState === 'ready' &&
      token !== undefined &&
      playerId !== undefined
    const identity = signedIn
      ? `ready:${settingsIdentity}`
      : `fallback:${settingsIdentity}`
    if (hydratedIdentity.current === identity) {
      return
    }
    hydratedIdentity.current = identity

    const stored = signedIn ? (playerSettings.snapshot?.settings ?? {}) : {}
    const nextSettings = gameSettingsFromUserSettings(stored)
    const nextShowAi = showAiScoresFromUserSettings(stored)
    pendingHydration.current = { settings: nextSettings, showAi: nextShowAi }
    dispatch({ type: 'applySettings', settings: nextSettings })
    scores.read(nextShowAi)
  }, [
    restoring,
    playerSettingsState,
    playerSettings.snapshot?.settings,
    settingsIdentity,
    playerId,
    token,
    scores,
    dispatch,
  ])

  // Every change after hydration writes the full document. A hydration render
  // never writes, even though the game settings arrive as a new value.
  useEffect(() => {
    if (playerSettingsState !== 'ready') {
      return
    }

    const decision = settingsSaveDecision(
      settings,
      showAiScores,
      pendingHydration.current,
    )
    if (decision.wait) {
      pendingHydration.current = decision.pending
      if (decision.saveAfterHydration) {
        savePlayerSettings(
          userSettingsFromGameSettings(settings, showAiScores),
        )
      }
      return
    }

    savePlayerSettings(userSettingsFromGameSettings(settings, showAiScores))
  }, [
    playerSettingsState,
    savePlayerSettings,
    settings,
    showAiScores,
  ])

  // The game dialog reads the best results of the game that owns one stored row.
  // Its AI checkbox shares the panel value, so the two surfaces never disagree.
  const [gameScoresRow, setGameScoresRow] = useState<HighScoreRow | undefined>(
    undefined,
  )
  const [gameScoresTrigger, setGameScoresTrigger] =
    useState<HTMLButtonElement | null>(null)
  const gameScores = useGameHighScores()
  const [enginesOpen, setEnginesOpen] = useState(false)
  const [enginesTrigger, setEnginesTrigger] =
    useState<HTMLButtonElement | null>(null)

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
    if (next !== rightPanel) {
      setRightPanel(next)
      clientLogger.debug('Right panel changed', { panel: next })
    }
    if (next === 'high-scores') {
      scores.read(showAiScores)
    }
  }

  function changeShowAiScores(next: boolean) {
    if (next === showAiScores) {
      return
    }
    setAiChoice({ identity: settingsIdentity, value: next })
    clientLogger.debug('AI scores shown', { ai: next })
    if (rightPanel === 'high-scores') {
      scores.read(next)
    }
  }

  // The dialog filters its cached both answer locally, so its checkbox changes
  // only the shared value. The panel reads once when the dialog closes.
  function changeDialogShowAiScores(next: boolean): void {
    if (next === showAiScores) {
      return
    }
    setAiChoice({ identity: settingsIdentity, value: next })
    clientLogger.debug('AI scores shown', { ai: next })
    panelScoresStale.current = true
  }

  function openGameScores(
    row: HighScoreRow,
    trigger: HTMLButtonElement,
  ): void {
    setGameScoresTrigger(trigger)
    setGameScoresRow(row)
    gameScores.read(row.sessionId)
  }

  function closeGameScores(): void {
    setGameScoresRow(undefined)
    if (panelScoresStale.current) {
      panelScoresStale.current = false
      scores.read(showAiScores)
    }
  }

  function openEngines(trigger: HTMLButtonElement): void {
    setEnginesTrigger(trigger)
    setEnginesOpen(true)
  }

  function applyEngines(engineIds: readonly DemoEngineId[]): void {
    dispatch({ type: 'setDemoEngines', engineIds })
    setEnginesOpen(false)
  }

  // A replay start reads the stored game, counts down, and then opens the whole
  // board set on that game. The dialog closes first, because the overlay covers
  // the stage and the dialog covers the page.
  const replayStart = useReplayStart((target) => {
    setGameScoresRow(undefined)
    dispatch({
      type: 'replay',
      game: target.game,
      level: target.level ?? settings.startingLevel,
    })
  })

  function startReplay(row: HighScoreRow): void {
    replayStart.start(row.sessionId)
  }

  // A running player game owns the board, so the stored rows offer no `Scores`
  // and no `Play` action until it ends.
  const rowActionsDisabled = scoreActionsDisabled(phase)
  // A pending start owns the board stage, so the game-over card, the paused card,
  // and the demo badges stay out of it.
  const replayState = replayStart.state
  const replayPending = replayState !== undefined

  // Escape ends a pending start and starts nothing.
  useEffect(() => {
    if (replayStart.state === undefined) {
      return undefined
    }

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        event.preventDefault()
        replayStart.cancel()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [replayStart])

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
  useKeyboardControls(phase, dispatch, !replayPending)
  // A finished game sends its import, and the score tables refresh once the
  // row is stored. The list reads even while the rail shows, so the table is
  // current when the operator selects it. A guest sends nothing, and a refused
  // token returns the page to the guest header.
  const refreshScores = () => {
    scores.read(showAiScores)
    if (gameScoresRow !== undefined) {
      gameScores.read(gameScoresRow.sessionId)
    }
  }
  useSessionImport(state, token, refreshScores, onAuthRejected)
  // A replay cycle also records each rail session, so a better rail result
  // replaces its stored one.
  useDemoSessionImport(state, refreshScores)
  useOneShotTimer(
    phase === 'game-over' && !gameOverReady,
    GAME_OVER_COOLDOWN_MS,
    GAME_OVER_COOLDOWN_ACTION,
    dispatch,
  )
  // The attract cycle restarts only once every board has ended, so a finished
  // main demo waits for the rail instead of starting a new demo beside it.
  useOneShotTimer(
    isDemoCycleOver(state),
    GAME_OVER_COOLDOWN_MS,
    DEMO_RESTART_ACTION,
    dispatch,
  )

  const label = PHASE_LABELS[phase]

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
            {replayState === undefined ? null : (
              // A pending replay start owns the stage: the game-over card and the
              // paused card would otherwise stack over the countdown and take
              // their clicks.
              <ReplayOverlay state={replayState} onClose={replayStart.cancel} />
            )}
            {replayPending || !isPausePhase(phase) || statsOpen ? null : (
              <PauseOverlay
                phase={phase}
                session={session}
                boardName={name}
                game={game}
                demoReplay={demoReplay}
                isAdmin={isAdmin}
                onResume={() => dispatch({ type: 'resume' })}
              />
            )}
            {replayPending || phase !== 'game-over' ? null : (
              <GameOverOverlay
                ready={gameOverReady}
                dispatch={dispatch}
                isGuest={token === undefined}
                isReplay={replay !== undefined}
                onLoginRequired={onLoginRequired}
              />
            )}
            {!replayPending && phase === 'demo' && (
              <p className="demo-badge">Demo вЂ” press Space to play</p>
            )}
            {!replayPending && phase === 'demo-over' && (
              <p className="demo-badge">
                Demo over вЂ” press Space for the next demo
              </p>
            )}
          </div>
          <div className="game__bottom">
            <Controls
              phase={phase}
              level={level}
              extraLevel={extraLevel}
              dispatch={dispatch}
            />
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
          onOpenEngines={openEngines}
          demoBoards={demoBoards}
          dispatch={dispatch}
          canSwap={canSwapBoards}
          demoPaused={phase === 'demo-paused'}
          scores={scores}
          currentRow={currentPlayerRow}
          showAiScores={showAiScores}
          onShowAiScoresChange={changeShowAiScores}
          onOpenGameScores={openGameScores}
          onStartReplay={startReplay}
          actionsDisabled={rowActionsDisabled}
        />
      </div>
      {gameScoresRow === undefined ? null : (
        <GameHighScoreDialog
          scores={gameScores}
          returnFocusTo={gameScoresTrigger}
          replayName={gameScoresRow.name}
          showAiScores={showAiScores}
          onShowAiScoresChange={changeDialogShowAiScores}
          actionsDisabled={rowActionsDisabled}
          onStartReplay={() => {
            closeGameScores()
            startReplay(gameScoresRow)
          }}
          onClose={closeGameScores}
        />
      )}
      {enginesOpen ? (
        <SelectDemoEnginesDialog
          selectedIds={settings.demoEngineIds}
          returnFocusTo={enginesTrigger}
          onApply={applyEngines}
          onClose={() => setEnginesOpen(false)}
        />
      ) : null}
    </section>
  )
}

