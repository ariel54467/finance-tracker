import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Context providers intentionally colocate their `use*` hook with the
      // Provider component; the only cost is HMR granularity.
      'react-refresh/only-export-components': 'off',
      // We sync React state from external systems (Firebase auth + Firestore
      // subscriptions), which legitimately calls setState inside effects.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
])
