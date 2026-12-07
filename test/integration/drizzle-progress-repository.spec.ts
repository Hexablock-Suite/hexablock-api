import { SyncProgressStoreTestApi } from '../support/testing-api/sync-progress-store.test-api.js';

// The boot and the migrations of PGlite take seconds on a loaded machine,
// so a hook pays them.
let sync: SyncProgressStoreTestApi;

beforeEach(async () => {
  sync = await new SyncProgressStoreTestApi().openTheStore();
});

afterEach(async () => {
  await sync.closeTheStore();
});

// API-FR-02: SyncProgress with its real repository on PGlite
// (R-database-harness).
describe('SyncProgressUseCase with DrizzleProgressRepository', () => {
  // The advisory lock makes the second sync read what the first one saved,
  // and the domain keeps the highest score (API-FR-02). PGlite runs one
  // session, so this test shows the result, not the lock under real
  // concurrent Postgres sessions.
  it('should_keep_highest_score_when_two_syncs_of_same_game_overlap', async () => {
    await sync.whenTwoScoresOfTheSameGameOverlap('fit', 500, 100);

    sync.thenTheStoreHoldsTheHighScore(500);
  });
});
