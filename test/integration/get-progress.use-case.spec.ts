import { GetProgressStoreTestApi } from '../support/testing-api/get-progress-store.test-api.js';

// PRG-40: a row stored before the incoming bounds of #135 keeps its values
// and still reads. Only a value that a client sends meets the bounds, so the
// use case reads the row through the real repository (API-FR-02).
describe('GetProgressUseCase on the real store (API-FR-02)', () => {
  let getProgress: GetProgressStoreTestApi;

  beforeEach(async () => {
    getProgress = await new GetProgressStoreTestApi().openTheStore();
  });

  afterEach(async () => {
    await getProgress.closeTheStore();
  });

  it('should_give_the_stored_values_when_a_stored_row_passes_the_incoming_bounds', async () => {
    const rows = {
      gameId: `hexa-${'f'.repeat(95)}`,
      highScore: 120,
      updatedAt: new Date('2026-11-06T10:00:00.000Z'),
      results: [
        { levelId: 'fit\u000701', stars: 3, moves: 12, elapsedMs: 45_000 },
        { levelId: 'l'.repeat(100), stars: 2, moves: 30, elapsedMs: 90_000 },
      ],
    };
    getProgress.givenTheStoreHolds(rows);

    await getProgress.whenGettingTheProgressOf(rows.gameId);

    getProgress.thenTheProgressHolds(rows);
  });
});
