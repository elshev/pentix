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
 * The stable HTML metadata of each credential field. Password managers read the
 * ids, names, and autocomplete values; the repeat field opts out of their fill
 * and save paths through the vendor ignore attributes.
 */
export const AUTH_FIELD_METADATA = Object.freeze({
  name: Object.freeze({
    id: 'auth-name',
    name: 'username',
    autoComplete: 'username',
  }),
  password: Object.freeze({
    id: 'auth-password',
    name: 'password',
    autoComplete: Object.freeze({
      login: 'current-password',
      register: 'new-password',
    } as const),
  }),
  confirmation: Object.freeze({
    id: 'auth-password-confirmation',
    name: 'passwordConfirmation',
    autoComplete: 'off',
    ignoreAttributes: Object.freeze({
      'data-1p-ignore': 'true',
      'data-bwignore': 'true',
      'data-lpignore': 'true',
      'data-protonpass-ignore': 'true',
    } as const),
  }),
} as const)

/** Returns the password autocomplete value of one form mode. */
export function passwordAutoComplete(mode: AuthFormMode): string {
  return AUTH_FIELD_METADATA.password.autoComplete[mode]
}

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
