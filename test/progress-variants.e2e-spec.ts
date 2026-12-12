import { levelJson } from './support/level-format.js';
import { ProgressEndpointTestApi } from './support/testing-api/http/progress-endpoint.test-api.js';

// API-NFR-03: one save-and-load test per variant. Fit and Sort save level
// results. Lines and Merge save a high score. Each load test saves its own
// gameId and one other variant, then reads its gameId back. The read must
// return only the entry of that gameId.
const AT = new Date('2026-11-06T10:00:00.000Z');

interface Variant {
  readonly gameId: string;
  // The body of POST /progress.
  readonly save: object;
  // The ProgressDto that the API answers for that body.
  readonly entry: object;
}

const LINES: Variant = {
  gameId: 'hexa-lines',
  save: { gameId: 'hexa-lines', score: 120 },
  entry: { gameId: 'hexa-lines', highScore: 120, updatedAt: AT.toISOString(), results: [] },
};

const MERGE: Variant = {
  gameId: 'hexa-merge',
  save: { gameId: 'hexa-merge', score: 2048 },
  entry: { gameId: 'hexa-merge', highScore: 2048, updatedAt: AT.toISOString(), results: [] },
};

const FIT_LEVEL = { levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 45000 };
const FIT: Variant = {
  gameId: 'hexa-fit',
  save: { gameId: 'hexa-fit', results: [FIT_LEVEL] },
  entry: { gameId: 'hexa-fit', highScore: null, updatedAt: AT.toISOString(), results: [FIT_LEVEL] },
};

const SORT_LEVEL = { levelId: 'sort-01', stars: 2, moves: 30, elapsedMs: 90000 };
const SORT: Variant = {
  gameId: 'hexa-sort',
  save: { gameId: 'hexa-sort', results: [SORT_LEVEL] },
  entry: {
    gameId: 'hexa-sort',
    highScore: null,
    updatedAt: AT.toISOString(),
    results: [SORT_LEVEL],
  },
};

describe('progress save and load per variant (API-NFR-03)', () => {
  let progress: ProgressEndpointTestApi;

  // A result needs its stored level (#135).
  beforeEach(() => {
    progress = new ProgressEndpointTestApi()
      .givenTheInstant(AT)
      .givenTheStoredLevels(levelJson('hexa-fit', 'fit-01'), levelJson('hexa-sort', 'sort-01'))
      .givenASignedInPlayer('ada');
  });

  it.each([LINES, FIT, SORT, MERGE])(
    'should_answer_the_saved_entry_when_a_variant_is_saved: $gameId',
    async ({ save, entry }) => {
      await progress.whenSyncing('ada', save);

      progress.thenTheAnswerIsTheProgress(entry);
    },
  );

  // The other variant is stored too, so the read excludes a stored entry.
  it('should_load_only_lines_high_score_when_lines_and_fit_are_saved', async () => {
    progress.givenASync('ada', LINES.save).givenASync('ada', FIT.save);

    await progress.whenReadingTheProgress('ada', LINES.gameId);

    progress.thenTheAnswerIsTheProgress(LINES.entry);
  });

  it('should_load_only_fit_level_results_when_fit_and_lines_are_saved', async () => {
    progress.givenASync('ada', FIT.save).givenASync('ada', LINES.save);

    await progress.whenReadingTheProgress('ada', FIT.gameId);

    progress.thenTheAnswerIsTheProgress(FIT.entry);
  });

  it('should_load_only_sort_level_results_when_sort_and_merge_are_saved', async () => {
    progress.givenASync('ada', SORT.save).givenASync('ada', MERGE.save);

    await progress.whenReadingTheProgress('ada', SORT.gameId);

    progress.thenTheAnswerIsTheProgress(SORT.entry);
  });

  it('should_load_only_merge_high_score_when_merge_and_sort_are_saved', async () => {
    progress.givenASync('ada', MERGE.save).givenASync('ada', SORT.save);

    await progress.whenReadingTheProgress('ada', MERGE.gameId);

    progress.thenTheAnswerIsTheProgress(MERGE.entry);
  });
});
