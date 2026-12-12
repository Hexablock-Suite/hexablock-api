import { ProgressEndpointTestApi } from './support/testing-api/http/progress-endpoint.test-api.js';

// #135: a value that a client sends must fit its column and the bounds of
// its value object, so it stops at the border with 400 and the text of its
// rule.
const FIT_LEVEL = { levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 45000 };
const COLUMN_MAX = 2_147_483_647;
const LONG_GAME_ID = 'a'.repeat(200);
const LONG_LEVEL_ID = 'f'.repeat(10_000);
const LEVEL_ID_PROBLEM =
  'levelId must be a non-blank string of 1 to 64 characters with no control character.';

describe('progress value bounds (#135, API-FR-02, API-FR-06)', () => {
  let progress: ProgressEndpointTestApi;

  beforeEach(() => {
    progress = new ProgressEndpointTestApi();
  });

  // The five requests of the table of #135. Each one answered 200 or 500
  // before the bounds.
  it.each([
    [
      'a gameId of 200 characters with stars 9',
      { gameId: LONG_GAME_ID, results: [{ ...FIT_LEVEL, stars: 9 }] },
      `gameId must be a lowercase slug of 1 to 64 characters, got "${LONG_GAME_ID}".`,
    ],
    [
      'a levelId of 10000 characters',
      { gameId: 'hexa-fit', results: [{ ...FIT_LEVEL, levelId: LONG_LEVEL_ID }] },
      LEVEL_ID_PROBLEM,
    ],
    [
      'stars over the integer column',
      { gameId: 'hexa-fit', results: [{ ...FIT_LEVEL, stars: 3_000_000_000 }] },
      `stars must be a non-negative integer of at most ${COLUMN_MAX}, got 3000000000.`,
    ],
    [
      'moves over the integer column',
      { gameId: 'hexa-fit', results: [{ ...FIT_LEVEL, moves: 3_000_000_000 }] },
      `moves must be a non-negative integer of at most ${COLUMN_MAX}, got 3000000000.`,
    ],
    [
      'an elapsed time over the bound',
      { gameId: 'hexa-fit', results: [{ ...FIT_LEVEL, elapsedMs: 3_000_000_000 }] },
      `elapsedMs must be a non-negative integer of at most ${COLUMN_MAX}, got 3000000000.`,
    ],
    [
      'a levelId with a NUL character',
      { gameId: 'hexa-fit', results: [{ ...FIT_LEVEL, levelId: 'fi\u0000t' }] },
      LEVEL_ID_PROBLEM,
    ],
  ])(
    'should_answer_bad_request_with_the_rule_and_store_nothing_when_a_sync_sends_a_value_over_its_bound',
    async (_case, body, problem) => {
      progress.givenASignedInPlayer('ada');

      await progress.whenSyncing('ada', body);

      progress.thenTheAnswerIsBadRequest(problem);
      progress.thenNoProgressIsStored();
    },
  );
});
