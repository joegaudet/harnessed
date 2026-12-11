import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // A setup file, not an import in the test: `pnpm typecheck:tools` has the tests of each
    // package in one program, and an import here puts the built types of `should` before the
    // source types that its own tests extend.
    setupFiles: ['@harnessed-ts/should/register'],
  },
})
