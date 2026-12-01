/**
 * The authentication controls of the Pentix header: two buttons for a guest and
 * the player name with a logout button for a signed-in player.
 */
import type { AuthMode, AuthStatus } from './useAuth.ts'

interface AuthControlsProps {
  readonly status: AuthStatus
  readonly name?: string
  readonly busy: boolean
  readonly onOpen: (mode: AuthMode) => void
  readonly onLogout: () => void
}

export function AuthControls({
  status,
  name,
  busy,
  onOpen,
  onLogout,
}: AuthControlsProps) {
  if (status === 'signed-in' && name !== undefined) {
    return (
      <div className="auth">
        <span className="auth__name">{name}</span>
        <button
          type="button"
          className="auth__button auth__button--secondary"
          disabled={busy}
          onClick={onLogout}
        >
          Log out
        </button>
      </div>
    )
  }

  // One button: the dialog carries the way to register, so a guest sees the
  // action that most visitors need.
  return (
    <div className="auth">
      <button
        type="button"
        className="auth__button"
        disabled={status !== 'guest'}
        onClick={() => onOpen('login')}
      >
        Log in
      </button>
    </div>
  )
}
