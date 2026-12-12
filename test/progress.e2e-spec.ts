import { levelJson } from './support/level-format.js';
import { ProgressEndpointTestApi } from './support/testing-api/http/progress-endpoint.test-api.js';

// API-FR-02: the rules of the HTTP border for the values of a sync (PRG-28
// to PRG-31 of docs/architecture/classes.md). A value that breaks its rule
// gets 400 with the ErrorDto body of API-FR-06, and the API stores nothing of
// it. The use case tests hold the rules of the progress.
const FIT_LEVEL = { levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 45000 };

describe('progress endpoints (API-FR-02, API-FR-06)', () => {
  let progress: ProgressEndpointTestApi;

  // A result needs its stored level (#135).
  beforeEach(() => {
    progress = new ProgressEndpointTestApi()
      .givenASignedInPlayer('ada')
      .givenTheStoredLevels(levelJson('hexa-fit', 'fit-01'), levelJson('hexa-fit', 'fit-02'));
  });

  it('should_return_bad_request_error_body_and_keep_entry_when_score_breaks_its_rule', async () => {
    progress.givenASync('ada', { gameId: 'hexa-lines', score: 120 });

    await progress.whenSyncing('ada', { gameId: 'hexa-lines', score: -1 });

    progress.thenTheAnswerIsBadRequest('score must be a non-negative integer, got -1.');
    progress.thenTheStoredHighScoreIs('ada', 'hexa-lines', 120);
  });

  it('should_return_a_body_without_user_id_when_a_progress_is_synced_and_read', async () => {
    await progress.whenSyncingAndReadingBack('ada', { gameId: 'hexa-fit', results: [FIT_LEVEL] });

    progress.thenEachBodyHoldsOnlyTheFields(['gameId', 'highScore', 'results', 'updatedAt']);
    progress.thenTheReadGivesTheBodyOfTheSync();
  });

  // The rows are PRG-29, PRG-30 and PRG-31. The other values of each sync
  // follow their rules.
  it.each([
    [{ stars: -2 }, 'stars must be a non-negative integer of at most 2147483647, got -2.'],
    [{ moves: -2 }, 'moves must be a non-negative integer of at most 2147483647, got -2.'],
    [{ elapsedMs: -3 }, 'elapsedMs must be a non-negative integer of at most 2147483647, got -3.'],
  ])(
    'should_return_bad_request_error_body_and_save_nothing_when_a_level_result_breaks_its_rule',
    async (broken, problem) => {
      await progress.whenSyncing('ada', {
        gameId: 'hexa-fit',
        score: 120,
        results: [FIT_LEVEL, { ...FIT_LEVEL, levelId: 'fit-02', ...broken }],
      });

      progress.thenTheAnswerIsBadRequest(problem);
      progress.thenNoProgressIsStored();
    },
  );

  // The first broken rule of a result gives the one problem of the answer.
  it('should_name_only_the_first_broken_field_when_several_fields_of_a_result_break_their_rules', async () => {
    await progress.whenSyncing('ada', {
      gameId: 'hexa-fit',
      results: [{ ...FIT_LEVEL, moves: -2, elapsedMs: -3 }],
    });

    progress.thenTheAnswerIsBadRequest(
      'moves must be a non-negative integer of at most 2147483647, got -2.',
    );
  });
});
