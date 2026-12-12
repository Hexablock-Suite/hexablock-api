import type { INestApplication, Provider, Type } from '@nestjs/common';
import { Test, type TestingModuleBuilder } from '@nestjs/testing';
import type { App } from 'supertest/types.js';
import { CLOCK, type Clock } from '../../../src/application/ports/clock.js';
import { GLOBAL_BOARD_READER } from '../../../src/application/ports/global-board-reader.js';
import { LEVEL_BOARD_READER } from '../../../src/application/ports/level-board-reader.js';
import { LEVEL_REPOSITORY } from '../../../src/application/ports/level-repository.js';
import { PROGRESS_REPOSITORY } from '../../../src/application/ports/progress-repository.js';
import { STOPWATCH, type Stopwatch } from '../../../src/application/ports/stopwatch.js';
import {
  USER_ID_GENERATOR,
  type UserIdGenerator,
} from '../../../src/application/ports/user-id-generator.js';
import { USER_REPOSITORY } from '../../../src/application/ports/user-repository.js';
import { AppModule } from '../../../src/infrastructure/app.module.js';
import { configureHttpApp } from '../../../src/infrastructure/http-app.js';
import { TEST_JWT_SECRET } from '../auth/test-jwt-secret.js';
import { FakeStopwatch } from '../fake-stopwatch.js';
import { TestStores } from './test-stores.js';

export { TEST_JWT_SECRET };

// AppModule still builds its pool, and a pool connects only on the first
// query. The tests replace the user, progress and level repositories and the
// board readers, so no query runs. The address refuses every connection, so
// a query by mistake fails the test.
const UNUSED_DATABASE_URL = 'postgres://test:test@127.0.0.1:1/unused';

// Sets the configuration that AppModule reads. Call vi.unstubAllEnvs() after the test.
// The list of level editors is empty, so no account may update the levels
// (#145). A LEVEL_EDITOR_IDS of the shell never reaches a test. The rate
// limit of sign-up and sign-in is off, because the tests sign in many times
// from one client (#170). An AUTH_RATE_LIMIT of the shell never reaches a test.
// No proxy is trusted (#264). A TRUST_PROXY of the shell never reaches a test.
export function stubTestEnvironment(): void {
  vi.stubEnv('JWT_SECRET', TEST_JWT_SECRET);
  vi.stubEnv('DATABASE_URL', UNUSED_DATABASE_URL);
  vi.stubEnv('LEVEL_EDITOR_IDS', '');
  vi.stubEnv('AUTH_RATE_LIMIT', 'off');
  vi.stubEnv('TRUST_PROXY', '');
}

export interface TestApp {
  readonly app: INestApplication<App>;
  readonly stores: TestStores;
  close(): Promise<void>;
}

export interface TestModuleOptions {
  // Extra controllers and providers of the root module of the test.
  readonly controllers?: Type<unknown>[];
  readonly providers?: Provider[];
  // Replaces the system clock, so a test can assert the stored instants.
  readonly clock?: Clock;
  // Replaces the random user ids, so a test knows the id of each account
  // before it signs up.
  readonly userIds?: UserIdGenerator;
  // Replaces the monotonic clock of the aspects, so a test knows each
  // duration that a log line holds (#181).
  readonly stopwatch?: Stopwatch;
}

export interface TestAppOptions extends Pick<TestModuleOptions, 'clock' | 'userIds'> {
  // The user ids that may update the levels (#145). Without it, no account may.
  readonly levelEditorIds?: readonly string[];
  // The AUTH_RATE_LIMIT of the app (#170). Without it, the limit is off.
  // null leaves the variable unset, so the default limit applies.
  readonly authRateLimit?: string | null;
  // The TRUST_PROXY of the app (#264). Without it, no proxy is trusted.
  readonly trustProxy?: string;
}

// Builds the module of AppModule on the given stores. The user, progress and
// level repositories and the board readers are the doubles of those stores,
// so no test connects to a database (#498). The function stubs no
// environment, so the provider composition of the contract job calls it
// outside Vitest too (#151).
export function testModuleOf(
  stores: TestStores,
  options: TestModuleOptions = {},
): TestingModuleBuilder {
  let builder = Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
    providers: options.providers ?? [],
  })
    .overrideProvider(USER_REPOSITORY)
    .useValue(stores.users)
    .overrideProvider(PROGRESS_REPOSITORY)
    .useValue(stores.progress)
    .overrideProvider(LEVEL_REPOSITORY)
    .useValue(stores.levels)
    .overrideProvider(GLOBAL_BOARD_READER)
    .useValue(stores.boards)
    .overrideProvider(LEVEL_BOARD_READER)
    .useValue(stores.boards);
  if (options.clock !== undefined) {
    builder = builder.overrideProvider(CLOCK).useValue(options.clock);
  }
  if (options.userIds !== undefined) {
    builder = builder.overrideProvider(USER_ID_GENERATOR).useValue(options.userIds);
  }
  if (options.stopwatch !== undefined) {
    builder = builder.overrideProvider(STOPWATCH).useValue(options.stopwatch);
  }
  return builder;
}

// Starts AppModule with the test configuration on new, empty stores. A test
// can read the rows that the stores hold. A stopwatch that never moves
// replaces the monotonic clock, so each log line ends with elapsedMs=0 (#181).
export async function createTestApp(
  controllers: Type<unknown>[] = [],
  options: TestAppOptions = {},
): Promise<TestApp> {
  stubTestEnvironment();
  if (options.levelEditorIds !== undefined) {
    vi.stubEnv('LEVEL_EDITOR_IDS', options.levelEditorIds.join(','));
  }
  if (options.authRateLimit !== undefined) {
    vi.stubEnv('AUTH_RATE_LIMIT', options.authRateLimit ?? undefined);
  }
  if (options.trustProxy !== undefined) {
    vi.stubEnv('TRUST_PROXY', options.trustProxy);
  }
  const stores = new TestStores();
  const moduleRef = await testModuleOf(stores, {
    controllers,
    clock: options.clock,
    userIds: options.userIds,
    stopwatch: new FakeStopwatch(),
  }).compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>({ logger: false });
  configureHttpApp(app);
  await app.init();
  return {
    app,
    stores,
    async close() {
      await app.close();
      vi.unstubAllEnvs();
    },
  };
}
