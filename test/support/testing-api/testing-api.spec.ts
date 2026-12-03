import { AuthenticateTokenTestApi } from './authenticate-token.test-api.js';
import { AuthorizationAspectTestApi } from './authorization-aspect.test-api.js';
import type { PersistenceDatabase } from '../../../src/adapters/persistence/drizzle-user-repository.js';
import { GetGlobalLeaderboardIntegrationTestApi } from './get-global-leaderboard.integration.test-api.js';
import { GetGlobalLeaderboardTestApi } from './get-global-leaderboard.test-api.js';
import { GetLevelLeaderboardIntegrationTestApi } from './get-level-leaderboard.integration.test-api.js';
import { GetLevelLeaderboardTestApi } from './get-level-leaderboard.test-api.js';
import { GetLevelsDatabaseTestApi } from './get-levels-database.test-api.js';
import { GetLevelsTestApi } from './get-levels.test-api.js';
import { GetProgressStoreTestApi } from './get-progress-store.test-api.js';
import { GetProgressTestApi } from './get-progress.test-api.js';
import { LevelValidatorsTestApi } from './level-validators.test-api.js';
import { LoggingAspectTestApi } from './logging-aspect.test-api.js';
import { LoginTestApi } from './login.test-api.js';
import { RegisterTestApi } from './register.test-api.js';
import { SessionAspectTestApi } from './session-aspect.test-api.js';
import { SyncProgressStoreTestApi } from './sync-progress-store.test-api.js';
import { SyncProgressTestApi } from './sync-progress.test-api.js';
import { UpdateLevelsTestApi } from './update-levels.test-api.js';
import { WhenOutcome } from './when-outcome.js';

// A then step reads the outcome of a when step. A then step that runs
// before any when step fails, so a when step without await, or no when
// step at all, cannot pass a test that reads an old state (#254).
// A Testing API over a real database reads it only in a when step, so these
// checks give it no database.
const NO_DATABASE = {} as unknown as PersistenceDatabase;

const TESTING_APIS: [string, () => object][] = [
  ['AuthenticateTokenTestApi', () => new AuthenticateTokenTestApi()],
  ['AuthorizationAspectTestApi', () => new AuthorizationAspectTestApi()],
  ['GetGlobalLeaderboardTestApi', () => new GetGlobalLeaderboardTestApi()],
  [
    'GetGlobalLeaderboardIntegrationTestApi',
    () => new GetGlobalLeaderboardIntegrationTestApi(NO_DATABASE),
  ],
  [
    'GetLevelLeaderboardIntegrationTestApi',
    () => new GetLevelLeaderboardIntegrationTestApi(NO_DATABASE),
  ],
  ['GetLevelLeaderboardTestApi', () => new GetLevelLeaderboardTestApi()],
  ['GetLevelsTestApi', () => new GetLevelsTestApi()],
  // No step reads the database, because no when step runs.
  [
    'GetLevelsDatabaseTestApi',
    () =>
      new GetLevelsDatabaseTestApi(() => {
        throw new Error('A then step read the database.');
      }),
  ],
  ['GetProgressStoreTestApi', () => new GetProgressStoreTestApi()],
  ['GetProgressTestApi', () => new GetProgressTestApi()],
  ['LevelValidatorsTestApi', () => new LevelValidatorsTestApi()],
  ['LoggingAspectTestApi', () => new LoggingAspectTestApi()],
  ['LoginTestApi', () => new LoginTestApi()],
  ['RegisterTestApi', () => new RegisterTestApi()],
  ['SessionAspectTestApi', () => new SessionAspectTestApi()],
  ['SyncProgressStoreTestApi', () => new SyncProgressStoreTestApi()],
  ['SyncProgressTestApi', () => new SyncProgressTestApi()],
  ['UpdateLevelsTestApi', () => new UpdateLevelsTestApi()],
];

// The names of the then steps of a Testing API.
function thenStepsOf(api: object): string[] {
  return Object.getOwnPropertyNames(Object.getPrototypeOf(api)).filter((name) =>
    name.startsWith('then'),
  );
}

// Runs one then step with no argument. The guard runs first, so the step
// needs no argument to fail.
function failsWithNoWhenStep(api: object, step: string): boolean {
  const run = Reflect.get(api, step) as () => void;
  try {
    run.call(api);
  } catch (error) {
    return error instanceof Error && error.message === WhenOutcome.NO_WHEN_STEP;
  }
  return false;
}

describe('The Testing APIs of the use case tests', () => {
  it.each(TESTING_APIS)('should_fail_each_then_step_when_no_when_step_ran', (_name, create) => {
    const api = create();
    const steps = thenStepsOf(api);

    expect(steps.length).toBeGreaterThan(0);
    expect(steps.filter((step) => !failsWithNoWhenStep(api, step))).toEqual([]);
  });
});

describe('WhenOutcome', () => {
  const failure = new Error('the port is down');

  it('should_fail_a_then_step_with_the_rejection_when_it_expects_no_rejection', async () => {
    const outcome = new WhenOutcome<number>();

    await outcome.record(() => Promise.reject(failure));

    expect(() => outcome.ran()).toThrow(failure);
  });

  it('should_pass_the_later_then_steps_when_a_then_step_read_the_rejection', async () => {
    const outcome = new WhenOutcome<number>();

    await outcome.record(() => Promise.reject(failure));

    expect(outcome.rejection()).toBe(failure);
    expect(() => outcome.ran()).not.toThrow();
  });

  it('should_fail_the_next_when_step_with_the_rejection_when_no_then_step_read_it', async () => {
    const outcome = new WhenOutcome<number>();
    await outcome.record(() => Promise.reject(failure));

    await expect(outcome.record(() => Promise.resolve(1))).rejects.toBe(failure);
  });

  it('should_fail_the_rejection_step_when_the_when_step_resolved', async () => {
    const outcome = new WhenOutcome<number>();

    await outcome.record(() => Promise.resolve(1));

    expect(outcome.value()).toBe(1);
    expect(() => outcome.rejection()).toThrow('The when step resolved, so it has no rejection.');
  });
});
