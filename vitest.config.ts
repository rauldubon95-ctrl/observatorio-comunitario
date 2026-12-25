import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unidad', include: ['pruebas/unidad/**/*.test.ts'] } },
      { test: { name: 'base', include: ['pruebas/base/**/*.test.ts'], fileParallelism: false, testTimeout: 30_000, hookTimeout: 60_000 } },
    ],
  },
})
