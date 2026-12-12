import { levelJson } from './support/level-format.js';
import {
  type BoardName,
  LeaderboardEndpointTestApi,
} from './support/testing-api/http/leaderboard-endpoint.test-api.js';
import { LevelEndpointTestApi } from './support/testing-api/http/level-endpoint.test-api.js';
import { ProgressEndpointTestApi } from './support/testing-api/http/progress-endpoint.test-api.js';

// Decision 3 of #135 (2026-11-17,
// https://github.com/Hexablock-Suite/hexablock-api/issues/135#issuecomment-6953000419):
// the bounds of gameId and levelId hold at every border. A path of the
// progress and leaderboard routes and the body of PUT /levels answer 400
// with the ErrorDto body and the rule text for an id outside them. An id
// of 64 characters keeps the answer that it had before the bounds.
const LONGEST_GAME_ID = 'a'.repeat(64);
const LONGEST_LEVEL_ID = 'f'.repeat(64);
const TOO_LONG_GAME_ID = 'a'.repeat(65);
const TOO_LONG_LEVEL_ID = 'f'.repeat(65);

const GAME_ID_PROBLEM = `gameId must be a lowercase slug of 1 to 64 characters, got "${TOO_LONG_GAME_ID}".`;
const LEVEL_ID_PROBLEM =
  'levelId must be a non-blank string of 1 to 64 characters with no control character.';

// Each case uses the Testing API of the route that it calls.
describe('id bounds at every border (#135 decision 3, API-FR-02, API-FR-06)', () => {
  let progress: ProgressEndpointTestApi;
  let leaderboard: LeaderboardEndpointTestApi;
  let levels: LevelEndpointTestApi;

  beforeEach(() => {
    progress = new ProgressEndpointTestApi();
    leaderboard = new LeaderboardEndpointTestApi();
    levels = new LevelEndpointTestApi();
  });

  it('should_answer_bad_request_with_the_rule_when_the_progress_path_holds_a_game_id_of_65_characters', async () => {
    progress.givenASignedInPlayer('ada');

    await progress.whenReadingTheProgress('ada', TOO_LONG_GAME_ID);

    progress.thenTheAnswerIsBadRequest(GAME_ID_PROBLEM);
  });

  it.each<[string, BoardName, string]>([
    [
      'a global board with a gameId of 65 characters',
      { gameId: TOO_LONG_GAME_ID },
      GAME_ID_PROBLEM,
    ],
    [
      'a level board with a gameId of 65 characters',
      { gameId: TOO_LONG_GAME_ID, levelId: 'fit-01' },
      GAME_ID_PROBLEM,
    ],
    [
      'a level board with a levelId of 65 characters',
      { gameId: 'hexa-fit', levelId: TOO_LONG_LEVEL_ID },
      LEVEL_ID_PROBLEM,
    ],
    [
      'a level board with a NUL in the levelId',
      { gameId: 'hexa-fit', levelId: 'fi\u0000t' },
      LEVEL_ID_PROBLEM,
    ],
  ])(
    'should_answer_bad_request_with_the_rule_when_a_path_holds_an_id_outside_its_bounds',
    async (_case, board, problem) => {
      leaderboard.givenASignedInPlayer('ada').givenTheStoredLevels(levelJson('hexa-fit', 'fit-01'));

      await leaderboard.whenReadingTheBoard('ada', board);

      leaderboard.thenTheAnswerIsBadRequest(problem);
    },
  );

  it.each([
    ['a levelId of 65 characters', TOO_LONG_LEVEL_ID],
    ['a tab in the levelId', 'fit\t01'],
    ['a NUL in the levelId', 'fi\u0000t'],
  ])(
    'should_answer_bad_request_and_store_no_level_when_put_levels_sends_a_level_id_outside_its_bounds',
    async (_case, levelId) => {
      levels.givenASignedInLevelEditor('ada');

      await levels.whenUpdatingTheLevels('ada', { levels: [levelJson('hexa-fit', levelId)] });

      levels.thenTheAnswerIsBadRequest(`levels[0]: ${LEVEL_ID_PROBLEM}`);
      levels.thenTheStoredLevelsAre([]);
    },
  );

  it('should_answer_not_found_when_the_progress_path_holds_a_game_id_of_64_characters', async () => {
    progress.givenASignedInPlayer('ada');

    await progress.whenReadingTheProgress('ada', LONGEST_GAME_ID);

    progress.thenTheAnswerIsNotFound(`No progress for gameId ${LONGEST_GAME_ID}`);
  });

  it('should_answer_ok_with_empty_boards_when_the_leaderboard_path_holds_a_game_id_of_64_characters', async () => {
    leaderboard.givenASignedInPlayer('ada');

    await leaderboard.whenReadingTheBoard('ada', { gameId: LONGEST_GAME_ID });

    leaderboard.thenTheGlobalBoardIs(LONGEST_GAME_ID, [], []);
  });

  it('should_answer_not_found_when_the_level_board_path_holds_a_game_id_of_64_characters', async () => {
    leaderboard.givenASignedInPlayer('ada');

    await leaderboard.whenReadingTheBoard('ada', { gameId: LONGEST_GAME_ID, levelId: 'fit-01' });

    leaderboard.thenTheAnswerIsNotFound(`No level fit-01 for gameId ${LONGEST_GAME_ID}`);
  });

  it('should_store_the_level_when_put_levels_sends_a_level_id_of_64_characters', async () => {
    levels.givenASignedInLevelEditor('ada');

    await levels.whenUpdatingTheLevels('ada', {
      levels: [levelJson('hexa-fit', LONGEST_LEVEL_ID)],
    });

    levels.thenTheUpdateIsAcceptedWithNoBody();
    levels.thenTheStoredLevelsAre([levelJson('hexa-fit', LONGEST_LEVEL_ID)]);
  });

  it('should_answer_an_empty_board_when_the_level_board_path_holds_a_level_id_of_64_characters', async () => {
    leaderboard
      .givenASignedInPlayer('ada')
      .givenTheStoredLevels(levelJson('hexa-fit', LONGEST_LEVEL_ID));

    await leaderboard.whenReadingTheBoard('ada', { gameId: 'hexa-fit', levelId: LONGEST_LEVEL_ID });

    leaderboard.thenTheLevelBoardIs('hexa-fit', LONGEST_LEVEL_ID, []);
  });
});
