/**
 * The rules of the one authentication form. They are pure, so a test reads the
 * same rule that the dialog applies.
 */

/** The two forms that the dialog shows. */
export type AuthFormMode = 'register' | 'login'

/** The values of one form. */
export interface AuthFormValues {
  readonly name: string
  readonly password: string
  readonly confirmation: string
}

/** Why one form may not send a request. */
export type AuthFormProblem = 'empty' | 'mismatch'

/** The message of the one local failure. */
export const PASSWORD_MISMATCH_MESSAGE = 'Passwords do not match.'

/**
 * Returns the problem of one form, or `undefined` when the form may send its
 * request. Login has no confirmation field, so it never reports a mismatch.
 */
export function authFormProblem(
  mode: AuthFormMode,
  values: AuthFormValues,
): AuthFormProblem | undefined {
  if (values.name.trim().length === 0 || values.password.length === 0) {
    return 'empty'
  }

  if (mode === 'login') {
    return undefined
  }

  if (values.confirmation.length === 0) {
    return 'empty'
  }

  return values.password === values.confirmation ? undefined : 'mismatch'
}
