import { ProgressMother } from '../../support/object-mother/progress-mother.js';
import { UserMother } from '../../support/object-mother/user-mother.js';
import { PlayerProgressTestApi } from '../../support/testing-api/player-progress.test-api.js';

const {
  START,
  FIVE_MINUTES_LATER: LATER,
  TEN_MINUTES_LATER: LATEST,
  NOT_AN_INSTANT,
} = ProgressMother;
const KEY = ProgressMother.key(1, 'fit');

function level(levelId: string, stars: number) {
  return ProgressMother.levelResult({ levelId, stars, moves: 10, elapsedMs: 30_000 });
}

function attempt(stars: number, moves: number, elapsedMs: number) {
  return ProgressMother.levelResult({ levelId: 'fit-01', stars, moves, elapsedMs });
}

// The aggregate root PlayerProgress is tested through its Testing API: the
// Testing API builds the root and reads it through its delivery, so a case
// names neither start() nor restore() nor the delivery (#404).
let progress: PlayerProgressTestApi;

beforeEach(() => {
  progress = new PlayerProgressTestApi();
});

describe('PlayerProgress', () => {
  it('should_start_with_no_high_score_and_no_results_when_progress_is_started', async () => {
    await progress.whenStartingWith(KEY, START);

    progress.thenTheKeyIsKept();
    progress.thenThereIsNoHighScore();
    progress.thenUpdatedAtIs(START);
    progress.thenTheResultsAre([]);
  });

  // A missing argument is a defect of the caller, not a broken rule of a
  // value. So the guard still throws, and no Result carries it (decision 11).
  // #107: the aggregate takes its identity as one ProgressKey, so a UserId
  // alone is not a key.
  it.each([[undefined], [UserMother.id(1)]])(
    'should_throw_a_type_error_when_the_key_is_missing',
    async (key) => {
      await progress.whenStartingWith(key, START);

      progress.thenTheCallIsRefusedWith(new TypeError('A progress needs a ProgressKey.'));
    },
  );

  // SyncInstant guards the rule of a valid instant. The aggregate takes only
  // a SyncInstant, so a Date or a missing instant is a defect of the caller.
  it.each([[NOT_AN_INSTANT], [undefined]])(
    'should_throw_a_type_error_when_the_instant_is_missing',
    async (at) => {
      await progress.whenStartingWith(KEY, at);

      progress.thenTheCallIsRefusedWith(new TypeError('The instant must be a SyncInstant.'));
    },
  );

  it('should_record_the_score_and_take_the_given_instant_when_score_is_recorded', async () => {
    progress.givenAStartedProgress();

    await progress.whenRecordingTheScore(120, LATER);

    progress.thenTheHighScoreIs(120);
    progress.thenUpdatedAtIs(LATER);
  });

  it('should_keep_the_high_score_and_take_the_instant_when_a_lower_score_is_recorded', async () => {
    progress.givenAStartedProgress().givenAHighScoreOf(120, START);

    await progress.whenRecordingTheScore(80, LATER);

    progress.thenTheHighScoreIs(120);
    progress.thenUpdatedAtIs(LATER);
  });

  // #97: updatedAt is the instant of the last sync. A level result moves it,
  // as a score does.
  it('should_move_updated_at_to_the_given_instant_when_a_level_is_recorded', async () => {
    progress.givenAStartedProgress();

    await progress.whenRecordingTheLevel(level('fit-01', 2), LATER);

    progress.thenUpdatedAtIs(LATER);
    progress.thenTheResultsAre([level('fit-01', 2)]);
  });

  // The aggregate keeps updatedAt from moving back, whatever the caller
  // passes. A record at an earlier instant still keeps the higher score.
  it('should_keep_updated_at_and_keep_the_higher_score_when_a_score_is_recorded_at_an_earlier_instant', async () => {
    progress.givenAStartedProgress().givenAHighScoreOf(80, LATEST);

    await progress.whenRecordingTheScore(120, LATER);

    progress.thenUpdatedAtIs(LATEST);
    progress.thenTheHighScoreIs(120);
  });

  it('should_keep_updated_at_and_keep_the_better_result_when_a_level_is_recorded_at_an_earlier_instant', async () => {
    progress.givenAStartedProgress().givenTheLevelResults([level('fit-01', 1)], LATEST);

    await progress.whenRecordingTheLevel(level('fit-01', 3), LATER);

    progress.thenUpdatedAtIs(LATEST);
    progress.thenTheResultsAre([level('fit-01', 3)]);
  });

  // Score guards the rule of a valid score, and SyncInstant guards the rule
  // of a valid instant. The aggregate takes only these value objects, so
  // another argument is a defect of the caller, and the guard throws.
  it.each([
    [60, LATER],
    [undefined, LATER],
    [null, LATER],
    [ProgressMother.scoreOf(60), NOT_AN_INSTANT],
  ])(
    'should_throw_and_keep_state_when_score_is_not_a_score_or_instant_is_not_a_sync_instant',
    async (score, at) => {
      progress.givenAStartedProgress().givenAHighScoreOf(50, START);

      await progress.whenRecordingTheScoreAs(score, at);

      progress.thenTheCallIsRefusedWith(TypeError);
      progress.thenTheHighScoreIs(50);
      progress.thenUpdatedAtIs(START);
    },
  );

  it('should_take_the_higher_score_when_a_higher_score_is_recorded', async () => {
    progress.givenAStartedProgress().givenAHighScoreOf(120, START);

    await progress.whenRecordingTheScore(121, LATER);

    progress.thenTheHighScoreIs(121);
  });

  // A score of 0 is a score. Only a progress with no record has no high score.
  it('should_tell_a_zero_high_score_from_no_score_when_zero_is_recorded', async () => {
    progress.givenAStartedProgress();

    await progress.whenRecordingTheScore(0, LATER);

    progress.thenTheHighScoreIs(0);
  });

  // -0 is a non-negative integer: -0 < 0 is false. It counts as a zero score.
  it('should_record_a_zero_score_when_score_is_negative_zero', async () => {
    progress.givenAStartedProgress();

    await progress.whenRecordingTheScore(-0, LATER);

    progress.thenTheHighScoreIs(0);
    progress.thenUpdatedAtIs(LATER);
  });

  it('should_add_the_level_result_when_level_is_recorded', async () => {
    const first = level('fit-01', 2);
    const second = level('fit-02', 3);
    progress.givenAStartedProgress().givenTheLevelResults([first], START);

    await progress.whenRecordingTheLevel(second, START);

    progress.thenTheResultsAre([first, second]);
  });

  // One result per levelId, as the level_results key of DS-5. A better result
  // takes the place of the stored one (DS-4, DS-12).
  it('should_keep_one_result_per_level_when_same_level_is_recorded_again', async () => {
    const second = level('fit-02', 1);
    const retry = level('fit-01', 3);
    progress.givenAStartedProgress().givenTheLevelResults([level('fit-01', 2), second], START);

    await progress.whenRecordingTheLevel(retry, LATER);

    progress.thenTheResultsAre([retry, second]);
  });

  // A LevelId keeps its text as it arrives: letter case and spaces count.
  // So two ids that differ only there name two levels, and the progress
  // keeps a result for each one.
  it('should_keep_a_result_per_level_when_two_level_ids_differ_only_in_letter_case', async () => {
    const lower = level('fit-01', 1);
    const upper = level('FIT-01', 2);
    progress.givenAStartedProgress().givenTheLevelResults([lower], START);

    await progress.whenRecordingTheLevel(upper, START);

    progress.thenTheResultsAre([lower, upper]);
  });

  it('should_keep_a_result_per_level_when_two_level_ids_differ_only_in_a_space', async () => {
    const plain = level('fit-01', 1);
    const spaced = level(' fit-01', 3);
    progress.givenAStartedProgress().givenTheLevelResults([plain], START);

    await progress.whenRecordingTheLevel(spaced, START);

    progress.thenTheResultsAre([plain, spaced]);
  });

  // DS-4 orders the results of one level: more stars, then fewer moves, then
  // less time. DS-12 keeps the best one, so the order of the records does
  // not change what stays. Each step of the order has two rows, one per
  // order of the records. This test is the one place that pins the order
  // through the aggregate. A row gives the first record, the second record
  // and the result that stays.
  const moreStars = attempt(3, 25, 90_000);
  const fewerStars = attempt(2, 10, 30_000);
  const fewerMoves = attempt(2, 12, 90_000);
  const moreMoves = attempt(2, 13, 30_000);
  const lessTime = attempt(2, 12, 44_999);
  const moreTime = attempt(2, 12, 45_000);
  it.each([
    // More stars wins over more moves and more time.
    [moreStars, fewerStars, moreStars],
    [fewerStars, moreStars, moreStars],
    // On equal stars, fewer moves wins over more time.
    [fewerMoves, moreMoves, fewerMoves],
    [moreMoves, fewerMoves, fewerMoves],
    // On equal stars and moves, less time wins.
    [lessTime, moreTime, lessTime],
    [moreTime, lessTime, lessTime],
  ])(
    'should_keep_the_result_with_more_stars_then_fewer_moves_then_less_time_when_a_level_is_recorded_twice',
    async (first, second, better) => {
      progress.givenAStartedProgress().givenTheLevelResults([level('fit-02', 1), first], START);

      await progress.whenRecordingTheLevel(second, START);

      progress.thenTheResultsAre([level('fit-02', 1), better]);
    },
  );

  // The two results hold equal values, so only the object shows which one
  // stayed (PRG-13). No use case answer can show it.
  it('should_keep_the_stored_result_when_a_new_result_ties_on_stars_moves_and_time', async () => {
    const stored = attempt(2, 12, 45_000);
    const tie = attempt(2, 12, 45_000);
    progress.givenAStartedProgress().givenTheLevelResults([level('fit-02', 1), stored], START);

    await progress.whenRecordingTheLevel(tie, START);

    progress.thenTheResultsAre([level('fit-02', 1), stored]);
    progress.thenTheResultAtIsTheVeryResult(1, stored);
  });

  // A worse result changes no result, but the record still moves updatedAt
  // to its instant, as a lower score does.
  it('should_keep_the_better_result_and_take_the_instant_when_a_worse_result_of_the_level_is_recorded_after_it', async () => {
    const best = attempt(3, 9, 30_000);
    const other = level('fit-02', 1);
    progress.givenAStartedProgress().givenTheLevelResults([best, other], START);

    await progress.whenRecordingTheLevels([attempt(1, 30, 120_000), attempt(3, 9, 30_001)], LATER);

    progress.thenTheResultsAre([best, other]);
    progress.thenUpdatedAtIs(LATER);
  });

  it.each([
    [undefined, LATER, 'recordLevel needs a LevelResult.'],
    [level('fit-01', 2), NOT_AN_INSTANT, 'The instant must be a SyncInstant.'],
  ])(
    'should_throw_and_keep_state_when_result_or_instant_is_missing',
    async (result, at, message) => {
      progress.givenAStartedProgress();

      await progress.whenRecordingTheLevelAs(result, at);

      progress.thenTheCallIsRefusedWith(new TypeError(message));
      progress.thenTheResultsAre([]);
      progress.thenUpdatedAtIs(START);
    },
  );

  it('should_return_the_stored_state_when_progress_is_restored', async () => {
    const first = level('fit-01', 2);
    const second = level('fit-02', 3);

    await progress.whenRestoring({ highScore: 120, updatedAt: LATER, results: [first, second] });

    progress.thenTheKeyIsKept();
    progress.thenTheHighScoreIs(120);
    progress.thenUpdatedAtIs(LATER);
    progress.thenTheResultsAre([first, second]);
  });

  it('should_restore_no_high_score_when_stored_high_score_is_null', async () => {
    await progress.whenRestoring({ highScore: null, updatedAt: START, results: [] });

    progress.thenThereIsNoHighScore();
    progress.thenTheResultsAre([]);
  });

  // restore() checks each part with the same rules as start(), recordScore()
  // and recordLevel(). A part of another type is a defect of the caller.
  it.each([
    [{ key: undefined }],
    [{ key: UserMother.id(1) }],
    [{ highScore: 1 }],
    [{ highScore: undefined }],
    [{ updatedAt: NOT_AN_INSTANT }],
    [{ results: [undefined] }],
  ])('should_throw_when_stored_state_breaks_a_rule', async (broken) => {
    await progress.whenRestoringWithThePart(broken);

    progress.thenTheCallIsRefusedWith(TypeError);
  });

  // Score counts -0 as a zero score, and restore() keeps it.
  it('should_restore_a_zero_high_score_when_stored_high_score_is_negative_zero', async () => {
    await progress.whenRestoring({ highScore: -0, updatedAt: START, results: [] });

    progress.thenTheHighScoreIs(0);
  });

  // restore() records each stored result with recordLevel(), so the rule of
  // one result per levelId holds: the best result of a levelId stays (DS-4).
  // Each result takes the stored instant, so updatedAt stays.
  it('should_keep_the_best_result_per_level_and_the_stored_instant_when_stored_results_repeat_a_level_id', async () => {
    const best = level('fit-01', 3);
    const second = level('fit-02', 1);

    await progress.whenRestoring({
      highScore: null,
      updatedAt: LATER,
      results: [best, second, level('fit-01', 2)],
    });

    progress.thenTheResultsAre([best, second]);
    progress.thenUpdatedAtIs(LATER);
  });
});

// #96: the aggregate delivers its parts to a receiver of the border, as a
// value object delivers its datum (decision 15). This is the Memento of
// Millett and Tune: the receiver gets domain values, and the mappers read them.
describe('PlayerProgress delivery', () => {
  it('should_deliver_no_high_score_and_no_results_when_a_started_progress_delivers', async () => {
    progress.givenAStartedProgress();

    await progress.whenTheProgressDelivers();

    progress.thenThereIsNoHighScore();
    progress.thenUpdatedAtIs(START);
    progress.thenTheResultsAre([]);
  });

  it('should_hold_the_same_data_when_restored_from_the_values_that_it_delivered', async () => {
    progress
      .givenAStartedProgress()
      .givenAHighScoreOf(120, LATER)
      .givenTheLevelResults([level('fit-01', 2), level('fit-02', 3)], LATER);

    await progress.whenRestoringFromTheDeliveredParts();

    progress.thenTheRestoredProgressIsANewObject();
    progress.thenTheRestoredProgressIsTheSameProgress();
    progress.thenTheRestoredProgressHoldsTheSameParts();
  });

  // The aggregate gives its own copy of the list, so a border that changes
  // the list that it received does not change the results of the progress.
  it('should_deliver_the_same_results_when_the_border_changes_the_list_it_received', async () => {
    const first = level('fit-01', 2);
    const second = level('fit-02', 3);
    progress.givenAStartedProgress().givenTheLevelResults([first, second], LATER);

    await progress.whenTheBorderChangesTheListItReceived();

    progress.thenTheResultsAre([first, second]);
  });

  // The border reads each value object inside the aggregate only through
  // this delivery: the key gives its user and its game, the score and the
  // instant give their numbers, and each level result gives its four values
  // (#90, #95, #96, #107). Each value differs from the others, so a value
  // in the wrong place fails the test.
  it('should_give_the_border_the_value_of_each_part_when_the_border_receives_the_delivery', async () => {
    progress
      .givenAStartedProgress()
      .givenAHighScoreOf(120, LATER)
      .givenTheLevelResults(
        [
          ProgressMother.levelResult({
            levelId: 'fit-01',
            stars: 3,
            moves: 12,
            elapsedMs: 45_000,
          }),
        ],
        LATER,
      );

    await progress.whenTheBorderReceivesTheDelivery();

    progress.thenTheBorderReceives({
      userId: '00000000-0000-4000-8000-000000000001',
      gameId: 'fit',
      highScore: 120,
      updatedAt: new Date('2026-11-06T10:05:00.000Z'),
      results: [{ levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 45_000 }],
    });
  });
});

// #107: the aggregate holds its identity as one ProgressKey, and equals()
// compares the two keys.
describe('PlayerProgress identity', () => {
  it('should_be_the_same_progress_when_the_keys_are_equal_whatever_the_rest_holds', async () => {
    progress.givenAProgressRestoredFrom({
      highScore: 900,
      updatedAt: LATER,
      results: [level('fit-01', 3)],
    });

    await progress.whenComparingWithANewProgressOf(1, 'fit');

    progress.thenTheyAreTheSameProgress();
  });

  it.each([
    [2, 'fit'],
    [1, 'sort'],
  ])('should_not_be_the_same_progress_when_the_user_or_the_game_differs', async (user, gameId) => {
    progress.givenAStartedProgress();

    await progress.whenComparingWithANewProgressOf(user, gameId);

    progress.thenTheyAreNotTheSameProgress();
  });
});
