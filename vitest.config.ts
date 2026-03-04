import path from 'path'

import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    pool: 'forks',
    // Each test must complete within 8 s; keeps CI from hanging on regressions.
    testTimeout: 8000,
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    exclude: ['tests/e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html', 'lcov'],
      reportsDirectory: './coverage',
      include: [
        'lib/**/*.ts',
        'utils/**/*.ts',
        'workers/**/*.ts',
        'store/**/*.ts',
        'components/**/*.tsx',
        'scene/**/*.ts',
        'scene/**/*.tsx',
        'hooks/**/*.ts',
      ],
      thresholds: {
        lines: 0,
        branches: 0,
      },
    },
  },
})
