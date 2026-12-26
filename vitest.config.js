import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    setupFiles: ['./spec/setup.ts'],
    include: ['spec/**/*.spec.ts'],
    coverage: {
      include: ['src/**/*.ts', 'counties/**/*.ts'],
      exclude: ['src/cli.ts', 'src/fetch.ts'],
      thresholds: { 100: true }
    }
  }
})
