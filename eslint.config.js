import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  {
    files: ['src/**/*.tsx'],
    rules: {
      'no-restricted-syntax': ['error', {
        selector: String.raw`JSXText[value=/^\s*IF(\s*:\s*1997|\s+증권 전산망)?\s*$/i], JSXExpressionContainer > Literal[value=/^IF\s*:\s*1997$/i]`,
        message: '브랜드에는 GameLogo를 사용하세요. IF만 표시하면 <GameLogo short />를 사용하세요.',
      }],
    },
  },
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
])
