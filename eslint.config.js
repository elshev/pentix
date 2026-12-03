import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

/**
 * The native date members that read or build a local wall clock. Only
 * `packages/pentix-core/src/datetime.ts` may call them, because that module
 * converts every value through `luxon` in the `utc` zone.
 */
const LOCAL_CLOCK_MEMBERS = [
  'getFullYear',
  'getMonth',
  'getDate',
  'getDay',
  'getHours',
  'getMinutes',
  'getSeconds',
  'getMilliseconds',
  'getTimezoneOffset',
  'toISOString',
  'toLocaleString',
  'toLocaleDateString',
  'toLocaleTimeString',
]

const DATE_MODULE_HINT =
  'Use the pentix-core datetime module instead of a native date call.'

/**
 * `pentix-core` is consumed through the `#pentix/core` subpath that the root
 * `package.json` declares. A relative path into its `dist` folder states the
 * location a second time and breaks when a file moves.
 */
const CORE_IMPORT_MESSAGE =
  'Import pentix-core through the #pentix/core subpath, not a relative path into its dist folder.'

const coreImportRules = {
  'no-restricted-imports': [
    'error',
    {
      patterns: [
        {
          group: ['**/packages/pentix-core/dist/**'],
          message: CORE_IMPORT_MESSAGE,
        },
      ],
    },
  ],
}

const dateGuardRules = {
  'no-restricted-syntax': [
    'error',
    {
      selector: "NewExpression[callee.name='Date']",
      message: `${DATE_MODULE_HINT} utcInstantNow builds one instant.`,
    },
    {
      selector: "CallExpression[callee.name='Date']",
      message: `${DATE_MODULE_HINT} utcInstantNow builds one instant.`,
    },
    {
      selector:
        "MemberExpression[object.name='Date'][property.name=/^(parse|now)$/]",
      message: `${DATE_MODULE_HINT} utcDateFromMillis and utcMillisNow cover both calls.`,
    },
  ],
  'no-restricted-properties': [
    'error',
    ...LOCAL_CLOCK_MEMBERS.map((property) => ({
      property,
      message: `${DATE_MODULE_HINT} ${property} reads the machine zone.`,
    })),
  ],
}

export default defineConfig([
  globalIgnores(['dist', 'apps/*/dist', 'packages/*/dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
  },
  {
    files: ['apps/**/*.{ts,tsx}', 'packages/**/*.{ts,tsx}'],
    rules: dateGuardRules,
  },
  {
    files: [
      'apps/**/*.{ts,tsx,js,mjs}',
      'packages/**/*.{ts,tsx,js,mjs}',
      'tests/**/*.{ts,tsx,js,mjs}',
    ],
    rules: coreImportRules,
  },
  {
    files: ['packages/pentix-core/src/datetime.ts'],
    rules: {
      'no-restricted-syntax': 'off',
      'no-restricted-properties': 'off',
    },
  },
])
