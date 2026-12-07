import { defineConfig } from 'vitest/config';

// HTTP end-to-end tests. Vitest fails when this selection finds no file.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    exclude: ['test/fixtures/**', 'node_modules/**', 'dist/**'],
    // A maximum worker budget, not a per-machine optimum. Database-backed tests
    // each initialize their own PGlite WASM instance, and measured parallel
    // initialization inflated boot time beyond the existing test and hook
    // budgets. (#173)
    maxWorkers: 4,
    // Each account costs one scrypt hash at p=5, and each app start hashes the
    // dummy password of sign-in (#368). A slow CI runner needs more than the
    // default 5 s.
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
});
