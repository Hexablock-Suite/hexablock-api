import { levelJson } from './support/level-format.js';
import {
  type BoardName,
  LeaderboardEndpointTestApi,
} from './support/testing-api/http/leaderboard-endpoint.test-api.js';

// API-FR-03: a global leaderboard per gameId and, for Fit and Sort, a
// leaderboard per level. S3-09: both routes need an active session.
// API-FR-06: every error has the shared ErrorDto body. The routes, the rank
// and the page size come from the decision recorded on #83. The board of a
// level answers 404 when the level definitions do not hold the level (#146),
// so the filter cases store the levels whose boards they ask.
const FIT_01 = { levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 45000 };
const FIT_02 = { levelId: 'fit-02', stars: 2, moves: 20, elapsedMs: 60000 };

describe('leaderboard endpoints (API-FR-03, API-FR-06)', () => {
  let leaderboard: LeaderboardEndpointTestApi;

  beforeEach(() => {
    leaderboard = new LeaderboardEndpointTestApi();
  });

  // The #19 check: the board of a level holds only the results of that level
  // of that game, and the global board of a game holds only that game. Fit
  // has two levels, and Sort has a level with the levelId of a Fit level.
  describe('filter by game and by level', () => {
    beforeEach(() => {
      leaderboard
        .givenASignedInPlayer('ada')
        .givenASignedInPlayer('grace')
        .givenASignedInPlayer('linus')
        .givenTheStoredLevels(
          levelJson('hexa-fit', 'fit-01'),
          levelJson('hexa-fit', 'fit-02'),
          levelJson('hexa-sort', 'fit-01'),
        )
        .givenASync('ada', { gameId: 'hexa-fit', results: [FIT_01, FIT_02] })
        .givenASync('grace', { gameId: 'hexa-fit', results: [{ ...FIT_01, moves: 10 }] })
        .givenASync('linus', { gameId: 'hexa-sort', results: [{ ...FIT_01, stars: 1 }] })
        .givenASync('linus', { gameId: 'hexa-lines', score: 120 });
    });

    it('should_hold_only_the_results_of_the_game_when_two_games_have_a_level_with_one_level_id', async () => {
      await leaderboard.whenReadingTheBoard('ada', { gameId: 'hexa-fit', levelId: 'fit-01' });

      leaderboard.thenTheLevelBoardIs('hexa-fit', 'fit-01', [
        { rank: 1, username: 'grace', stars: 3, moves: 10, elapsedMs: 45000 },
        { rank: 2, username: 'ada', stars: 3, moves: 12, elapsedMs: 45000 },
      ]);
    });

    it('should_hold_only_the_results_of_the_level_when_players_sync_two_levels_of_one_game', async () => {
      await leaderboard.whenReadingTheBoard('ada', { gameId: 'hexa-fit', levelId: 'fit-02' });

      leaderboard.thenTheLevelBoardIs('hexa-fit', 'fit-02', [
        { rank: 1, username: 'ada', stars: 2, moves: 20, elapsedMs: 60000 },
      ]);
    });

    it('should_hold_only_the_standings_of_the_game_when_the_game_has_level_results', async () => {
      await leaderboard.whenReadingTheBoard('ada', { gameId: 'hexa-fit' });

      leaderboard.thenTheGlobalBoardIs(
        'hexa-fit',
        [],
        [
          {
            rank: 1,
            username: 'ada',
            stars: 5,
            levelsCompleted: 2,
            moves: 32,
            elapsedMs: 105000,
          },
          {
            rank: 2,
            username: 'grace',
            stars: 3,
            levelsCompleted: 1,
            moves: 10,
            elapsedMs: 45000,
          },
        ],
      );
    });

    it('should_hold_only_the_high_scores_of_the_game_when_the_game_has_no_levels', async () => {
      await leaderboard.whenReadingTheBoard('ada', { gameId: 'hexa-lines' });

      leaderboard.thenTheGlobalBoardIs(
        'hexa-lines',
        [{ rank: 1, username: 'linus', highScore: 120 }],
        [],
      );
    });
  });

  // The mapper of the border builds the GameId and the LevelId. A value that
  // breaks its rule stops there, so the client sees the 400 and its body.
  it.each<[BoardName, string]>([
    [
      { gameId: 'Hexa Fit' },
      'gameId must be a lowercase slug of 1 to 64 characters, got "Hexa Fit".',
    ],
    [
      { gameId: 'Hexa Fit', levelId: 'fit-01' },
      'gameId must be a lowercase slug of 1 to 64 characters, got "Hexa Fit".',
    ],
    [
      { gameId: 'hexa-fit', levelId: ' ' },
      'levelId must be a non-blank string of 1 to 64 characters with no control character.',
    ],
  ])(
    'should_return_bad_request_error_body_when_a_path_value_breaks_its_rule',
    async (board, problem) => {
      leaderboard.givenASignedInPlayer('ada');

      await leaderboard.whenReadingTheBoard('ada', board);

      leaderboard.thenTheAnswerIsBadRequest(problem);
    },
  );
});
