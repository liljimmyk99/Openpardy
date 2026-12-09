// @ts-check
import { builtinModules } from 'node:module'
import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import loggedPress from './eslint-rules/logged-press.mjs'

const nodeBuiltins = [...builtinModules, ...builtinModules.map((name) => `node:${name}`)]

/** Layering rules (AGENTS.md › Layers and processes). */
const layer = (/** @type {string} */ name, /** @type {string[]} */ forbiddenDirs) => ({
  group: forbiddenDirs.flatMap((dir) => [`**/${dir}`, `**/${dir}/**`]),
  message: `${name} must not import from ${forbiddenDirs.join(', ')} (see AGENTS.md › Layers).`,
})

export default tseslint.config(
  {
    ignores: ['out/**', 'dist/**', 'coverage/**', 'test-results/**', 'playwright-report/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: {
          allowDefaultProject: ['*.mjs', 'eslint-rules/*.mjs', 'tests/e2e/*.cjs'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      openpardy: { rules: { 'logged-press': loggedPress } },
    },
    rules: {
      'no-console': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: { globals: globals.node },
  },

  // core: pure TypeScript. No Node, Electron, DOM, React, timers, clock or randomness.
  {
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ...nodeBuiltins.map((name) => ({
              name,
              message: 'core is pure TypeScript: do I/O in main.',
            })),
            { name: 'electron', message: 'core must not import electron.' },
            { name: 'react', message: 'core must not import react.' },
            { name: 'react-dom', message: 'core must not import react-dom.' },
          ],
          patterns: [layer('core', ['main', 'preload', 'renderer', 'shared'])],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...['setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval'].map(
          (name) => ({ name, message: 'Use the injected scheduler (core/util/scheduler).' }),
        ),
        ...['window', 'document', 'navigator', 'localStorage'].map((name) => ({
          name,
          message: 'core must not touch the DOM.',
        })),
        ...['process', 'require', 'Buffer', '__dirname'].map((name) => ({
          name,
          message: 'core must not use Node globals.',
        })),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: 'Use the injected Clock (core/util/clock).' },
        {
          object: 'Math',
          property: 'random',
          message: 'Use the injected random (core/util/random).',
        },
        { object: 'performance', property: 'now', message: 'Use the injected Clock.' },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Use the injected Clock (core/util/clock).',
        },
      ],
    },
  },

  // shared: the IPC contract. Types only from core; nothing from main, preload or renderer.
  {
    files: ['src/shared/**/*.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [{ name: 'electron', message: 'shared is type-only and runs everywhere.' }],
          patterns: [
            layer('shared', ['main', 'preload', 'renderer']),
            {
              group: ['**/core', '**/core/**'],
              allowTypeImports: true,
              message: 'shared imports only types from core.',
            },
          ],
        },
      ],
    },
  },

  // main: never imports renderer code.
  {
    files: ['src/main/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [layer('main', ['renderer', 'preload'])] }],
    },
  },

  // preload: the typed bridge only.
  {
    files: ['src/preload/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [layer('preload', ['main', 'renderer'])] }],
    },
  },

  // renderer: React windows. No main, no Node, no electron; presses are logged.
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: globals.browser },
    rules: {
      ...reactHooks.configs.flat.recommended.rules,
      'openpardy/logged-press': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ...nodeBuiltins.map((name) => ({
              name,
              message: 'The renderer is sandboxed: ask main over IPC.',
            })),
            { name: 'electron', message: 'Use window.openpardy (the preload API).' },
          ],
          patterns: [layer('renderer', ['main', 'preload'])],
        },
      ],
    },
  },

  // Tests and tooling may log.
  {
    files: ['tests/**/*.ts', 'scripts/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
)
