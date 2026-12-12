import { defineConfig } from 'vitest/config';

// HTTP end-to-end tests. Vitest fails when this selection finds no file.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    exclude: ['test/fixtures/**', 'node_modules/**', 'dist/**'],
    // A maximum worker budget, not a per-machine optimum. #173 set it when each
    // test file started its own database. No test starts one now (#498), and the
    // budget stays until a measurement gives another value.
    maxWorkers: 4,
    // Each account costs one scrypt hash at p=5, and each app start hashes the
    // dummy password of sign-in (#368). A slow CI runner needs more than the
    // default 5 s.
    testTimeout: 15_000,
    hookTimeout: 15_000,
  },
});
