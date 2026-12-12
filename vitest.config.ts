import { defineConfig } from 'vitest/config';

// Unit, integration and gate tests. Vitest fails when this selection finds no
// file.
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts', 'test/**/*.spec.ts'],
    exclude: ['test/fixtures/**', 'node_modules/**', 'dist/**'],
    // A maximum worker budget, not a per-machine optimum. #173 set it when each
    // test file started its own database. No test starts one now (#498), and the
    // budget stays until a measurement gives another value.
    maxWorkers: 4,
  },
});
