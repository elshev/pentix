/** The replay overlay: one load line, then the prepare countdown, or a failure. */
import type { ReplayStartState } from './replayStartState.ts'

interface ReplayOverlayProps {
  /** The pending start, which the overlay shows. */
  readonly state: ReplayStartState
  /** Ends the pending start, from the failure card. */
  readonly onClose: () => void
}

/**
 * The one surface over the board stage between the press of `Play` and the first
 * piece. It joins the load of the stored game and the prepare countdown, so the
 * player sees one continuous start. It pauses nothing behind it.
 */
export function ReplayOverlay({ state, onClose }: ReplayOverlayProps) {
  return (
    <div
      className="replay-overlay"
      role="status"
      aria-live="polite"
      aria-label="Replay"
    >
      <div className="replay-overlay__card">
        {state.status === 'loading' && (
          <p className="replay-overlay__message">Loading…</p>
        )}
        {state.status === 'countdown' && (
          <p className="replay-overlay__count">{state.value}</p>
        )}
        {state.status === 'failed' && (
          <>
            <p className="replay-overlay__message">Replay unavailable.</p>
            <button
              type="button"
              className="overlay__button"
              onClick={onClose}
            >
              Close
            </button>
          </>
        )}
      </div>
    </div>
  )
}
