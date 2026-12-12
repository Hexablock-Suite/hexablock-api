import { ProgressMother } from '../../support/object-mother/progress-mother.js';
import { progressRowsOf } from '../../support/progress-rows.js';
import { GetProgressTestApi } from '../../support/testing-api/get-progress.test-api.js';

describe('GetProgressUseCase (API-FR-02)', () => {
  it('should_return_stored_progress_when_user_has_progress_for_game', async () => {
    const stored = ProgressMother.startedBy(1, 'hexa-lines');
    const getProgress = new GetProgressTestApi().givenAStoredProgress(stored);

    await getProgress.whenGettingTheProgressOf(1, 'hexa-lines');

    getProgress.thenTheProgressIs(stored);
  });

  it('should_fail_with_progress_not_found_when_no_progress_is_stored', async () => {
    const getProgress = new GetProgressTestApi();

    await getProgress.whenGettingTheProgressOf(1, 'hexa-lines');

    getProgress.thenNoProgressIsFound();
  });

  // PRG-40: a row stored before the incoming bounds of #135 keeps its values
  // and still reads. Only a value that a client sends meets the bounds.
  it('should_give_the_stored_values_when_a_stored_row_passes_the_incoming_bounds', async () => {
    const gameId = `hexa-${'f'.repeat(95)}`;
    const rows = progressRowsOf(1, {
      gameId,
      highScore: 120,
      updatedAt: new Date('2026-11-06T10:00:00.000Z'),
      results: [
        { levelId: 'fit\u000701', stars: 3, moves: 12, elapsedMs: 45_000 },
        { levelId: 'l'.repeat(100), stars: 2, moves: 30, elapsedMs: 90_000 },
      ],
    });
    const getProgress = new GetProgressTestApi().givenTheStoredRows(rows);

    await getProgress.whenGettingTheProgressOf(1, gameId);

    getProgress.thenTheProgressHolds(rows);
  });

  it('should_fail_with_progress_not_found_when_only_another_user_has_progress_for_game', async () => {
    const getProgress = new GetProgressTestApi().givenAStoredProgress(
      ProgressMother.startedBy(2, 'hexa-lines'),
    );

    await getProgress.whenGettingTheProgressOf(1, 'hexa-lines');

    getProgress.thenNoProgressIsFound();
  });
});
