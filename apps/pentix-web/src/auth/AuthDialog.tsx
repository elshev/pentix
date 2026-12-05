/**
 * The one authentication dialog. It holds the register and the login form, and
 * a switch that changes the form without losing the typed name. Register asks
 * for the password twice. The modal view supplies the focus rules, the Escape
 * key, and the popup layer.
 */
import { PASSWORD_MAX_LENGTH, USER_NAME_MAX_LENGTH } from '#pentix/core'
import { useRef, useState } from 'react'

import { Modal } from '../modal/Modal.tsx'
import {
  AUTH_FIELD_METADATA,
  authFormProblem,
  PASSWORD_MISMATCH_MESSAGE,
  passwordAutoComplete,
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
    <Modal
      titleId="auth-dialog-title"
      cardClass="dialog__card"
      onClose={onClose}
      initialFocus={nameRef}
    >
      <form
        className="dialog__form"
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <h2 className="dialog__title" id="auth-dialog-title">
          {TITLES[mode]}
        </h2>
        <label
          className="dialog__field"
          htmlFor={AUTH_FIELD_METADATA.name.id}
        >
          <span>Name</span>
          <input
            ref={nameRef}
            id={AUTH_FIELD_METADATA.name.id}
            type="text"
            name={AUTH_FIELD_METADATA.name.name}
            autoComplete={AUTH_FIELD_METADATA.name.autoComplete}
            maxLength={USER_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label
          className="dialog__field"
          htmlFor={AUTH_FIELD_METADATA.password.id}
        >
          <span>Password</span>
          <input
            id={AUTH_FIELD_METADATA.password.id}
            type="password"
            name={AUTH_FIELD_METADATA.password.name}
            autoComplete={passwordAutoComplete(mode)}
            maxLength={PASSWORD_MAX_LENGTH}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setLocalError(undefined)
            }}
          />
        </label>
        {mode === 'register' && (
          <label
            className="dialog__field"
            htmlFor={AUTH_FIELD_METADATA.confirmation.id}
          >
            <span>Repeat password</span>
            <input
              id={AUTH_FIELD_METADATA.confirmation.id}
              type="password"
              name={AUTH_FIELD_METADATA.confirmation.name}
              autoComplete={AUTH_FIELD_METADATA.confirmation.autoComplete}
              {...AUTH_FIELD_METADATA.confirmation.ignoreAttributes}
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
    </Modal>
  )
}
