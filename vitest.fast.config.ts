import { defineConfig } from 'vitest/config';
import unitConfig from './vitest.config.js';

// The fast feedback command (#256): the unit and domain tests only. They start
// no database. One of them starts the built API:
// test/unit/infrastructure/database-pool-shutdown.child.spec.ts runs
// dist/main.js in a child process. `pnpm test` still runs each of them.
export default defineConfig({
  ...unitConfig,
  test: {
    ...unitConfig.test,
    include: ['test/unit/**/*.spec.ts', 'test/domain/**/*.spec.ts'],
  },
});
