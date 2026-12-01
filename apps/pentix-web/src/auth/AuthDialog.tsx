/**
 * The one authentication dialog. It holds the register and the login form, and
 * a switch that changes the form without losing the typed name. Register asks
 * for the password twice.
 */
import { PASSWORD_MAX_LENGTH, USER_NAME_MAX_LENGTH } from '#pentix/core'
import { useEffect, useRef, useState } from 'react'

import {
  authFormProblem,
  PASSWORD_MISMATCH_MESSAGE,
} from './authForm.ts'
import type { AuthMode } from './useAuth.ts'

interface AuthDialogProps {
  readonly mode: AuthMode
  readonly busy: boolean
  readonly error?: string
  readonly onClose: () => void
  readonly onSwitchMode: (mode: AuthMode) => void
  readonly onSubmit: (name: string, password: string) => void
}

/** The title of each form. */
const TITLES: Readonly<Record<AuthMode, string>> = Object.freeze({
  register: 'Create your account',
  login: 'Log in',
})

/** The submit label of each form. */
const SUBMIT_LABELS: Readonly<Record<AuthMode, string>> = Object.freeze({
  register: 'Create account',
  login: 'Log in',
})

export function AuthDialog({
  mode,
  busy,
  error,
  onClose,
  onSwitchMode,
  onSubmit,
}: AuthDialogProps) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [localError, setLocalError] = useState<string | undefined>(undefined)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    nameRef.current?.focus()
  }, [])

  function submit() {
    if (busy) {
      return
    }

    const problem = authFormProblem(mode, { name, password, confirmation })
    if (problem === 'empty') {
      return
    }
    if (problem === 'mismatch') {
      setLocalError(PASSWORD_MISMATCH_MESSAGE)
      return
    }

    setLocalError(undefined)
    onSubmit(name.trim(), password)
  }

  const otherMode: AuthMode = mode === 'register' ? 'login' : 'register'
  const message = localError ?? error

  return (
    <div
      className="dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-dialog-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          onClose()
        }
      }}
    >
      <form
        className="dialog__card"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <h2 className="dialog__title" id="auth-dialog-title">
          {TITLES[mode]}
        </h2>
        <label className="dialog__field">
          <span>Name</span>
          <input
            ref={nameRef}
            type="text"
            name="name"
            autoComplete="username"
            maxLength={USER_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="dialog__field">
          <span>Password</span>
          <input
            type="password"
            name="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            maxLength={PASSWORD_MAX_LENGTH}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setLocalError(undefined)
            }}
          />
        </label>
        {mode === 'register' && (
          <label className="dialog__field">
            <span>Repeat password</span>
            <input
              type="password"
              name="passwordConfirmation"
              autoComplete="new-password"
              maxLength={PASSWORD_MAX_LENGTH}
              value={confirmation}
              onChange={(event) => {
                setConfirmation(event.target.value)
                setLocalError(undefined)
              }}
            />
          </label>
        )}
        <p className="dialog__error" role="alert">
          {message}
        </p>
        <div className="dialog__actions">
          <button type="submit" className="dialog__button" disabled={busy}>
            {SUBMIT_LABELS[mode]}
          </button>
          <button
            type="button"
            className="dialog__button dialog__button--secondary"
            onClick={onClose}
          >
            Cancel
          </button>
        </div>
        <button
          type="button"
          className={
            mode === 'login'
              ? 'dialog__switch dialog__switch--register'
              : 'dialog__switch'
          }
          onClick={() => {
            // The second password and the local message belong to the form that
            // the player leaves. The typed name stays.
            setConfirmation('')
            setLocalError(undefined)
            onSwitchMode(otherMode)
          }}
        >
          {mode === 'register'
            ? 'Already have an account? Log in'
            : 'No account yet? Register'}
        </button>
      </form>
    </div>
  )
}
