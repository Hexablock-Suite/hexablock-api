import { SyncProgressStoreTestApi } from '../support/testing-api/sync-progress-store.test-api.js';
import { testUserId } from '../support/user-ids.js';

// PRG-41: a stored value that breaks its rule is a server fault, and the
// row stays as it is (decision 11). The use case changes the progress
// through the real repository, so the store shows that it saves nothing.
describe('SyncProgressUseCase on the real store (API-FR-02, decision 11)', () => {
  let sync: SyncProgressStoreTestApi;

  beforeEach(async () => {
    sync = await new SyncProgressStoreTestApi().openTheStore();
  });

  afterEach(async () => {
    await sync.closeTheStore();
  });

  it('should_reject_the_sync_and_keep_the_row_when_a_stored_high_score_breaks_its_rule', async () => {
    const rows = {
      gameId: 'hexa-lines',
      highScore: -5,
      updatedAt: new Date('2026-11-06T10:00:00.000Z'),
      results: [],
    };
    sync.givenTheStoreHolds(rows);

    await sync.whenSyncingAScore('hexa-lines', 120);

    sync.thenTheSyncRejectsWith(
      `The progress rows of user ${testUserId(1)} and game hexa-lines break the rule invalid-score.`,
    );
    sync.thenTheStoreStillHolds(rows);
  });
});
