import { createTestDatabase, type TestDatabase } from '../support/test-database.js';
import { GetGlobalLeaderboardIntegrationTestApi } from '../support/testing-api/get-global-leaderboard.integration.test-api.js';

// One PGlite database serves the whole file, because the start of a PGlite
// database takes about one second. Each when step empties the tables first.
let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.close();
});

// API-FR-03 with the real DrizzleLeaderboardReader on in-memory PGlite
// (statement §3.6). The reader filters by gameId, keeps the players who have
// a result and joins the username of each account, and Standing.of() adds
// the totals of a standing up in the domain, so these rules run only with
// the real reader (#321). The cases check what the use case gives, so they
// still hold with the totals added up in the domain (#330).
describe('GetGlobalLeaderboardUseCase with the real reader (API-FR-03)', () => {
  let boards: GetGlobalLeaderboardIntegrationTestApi;

  beforeEach(() => {
    boards = new GetGlobalLeaderboardIntegrationTestApi(database.db);
  });

  // LDB-11 (decision of #82): a progress with no high score and an account
  // with no progress give no row of the board of scores.
  it('should_list_only_players_with_a_high_score_when_reading_the_board_of_scores', async () => {
    boards
      .givenTheProgress(1, 'hexa-lines', { score: 500 })
      .givenTheProgress(2, 'hexa-lines', {
        levels: [{ levelId: 'lines-01', stars: 2, moves: 10, elapsedMs: 40_000 }],
      })
      .givenAnAccount(3);

    await boards.whenReadingTheBoardsOf('hexa-lines');

    boards.thenTheBoardsAre({
      highScores: [{ rank: 1, player: 1, score: 500 }],
      standings: [{ rank: 1, player: 2, stars: 2, levels: 1 }],
    });
  });

  // LDB-12 (decision of #82): a player with a progress and a high score but
  // no level result completed no level, so the standings leave the player
  // out.
  it('should_leave_a_player_out_of_the_standings_when_the_player_has_no_level_result', async () => {
    boards.givenTheProgress(1, 'hexa-fit', { score: 900 }).givenTheProgress(2, 'hexa-fit', {
      levels: [{ levelId: 'fit-01', stars: 1, moves: 10, elapsedMs: 40_000 }],
    });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      highScores: [{ rank: 1, player: 1, score: 900 }],
      standings: [{ rank: 1, player: 2, stars: 1, levels: 1 }],
    });
  });

  // LDB-13 (S3-03): the totals of a standing add up the stars, the moves and
  // the time of every stored level result of the player.
  it('should_add_up_the_stars_the_moves_and_the_time_when_a_player_has_two_level_results', async () => {
    boards.givenTheProgress(1, 'hexa-fit', {
      levels: [
        { levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 40_000 },
        { levelId: 'fit-02', stars: 2, moves: 20, elapsedMs: 60_000 },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      standings: [{ rank: 1, player: 1, stars: 5, levels: 2, moves: 32, elapsedMs: 100_000 }],
    });
  });

  // LDB-14 (S3-03): each stored level result is one completed level, also a
  // result with 0 stars.
  it('should_count_a_level_as_completed_when_its_result_has_zero_stars', async () => {
    boards.givenTheProgress(1, 'hexa-fit', {
      levels: [
        { levelId: 'fit-01', stars: 0, moves: 30, elapsedMs: 90_000 },
        { levelId: 'fit-02', stars: 1, moves: 10, elapsedMs: 40_000 },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      standings: [{ rank: 1, player: 1, stars: 1, levels: 2, moves: 40, elapsedMs: 130_000 }],
    });
  });

  // LDB-15 (statement §5.2.3): the progress of another game gives no row of
  // either board, also when it has a high score and level results.
  it('should_list_only_the_entries_of_the_asked_game_when_two_games_have_progress', async () => {
    boards
      .givenTheProgress(1, 'hexa-fit', {
        score: 100,
        levels: [{ levelId: 'fit-01', stars: 1, moves: 10, elapsedMs: 40_000 }],
      })
      .givenTheProgress(2, 'hexa-sort', {
        score: 900,
        levels: [{ levelId: 'fit-01', stars: 3, moves: 5, elapsedMs: 10_000 }],
      });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      highScores: [{ rank: 1, player: 1, score: 100 }],
      standings: [{ rank: 1, player: 1, stars: 1, levels: 1 }],
    });
  });

  // LDB-17 (API-FR-03, #230): each row of both boards carries the username
  // of the account of its player, with the letter case of sign-up.
  it('should_give_each_row_the_username_of_its_account_when_reading_both_global_boards', async () => {
    boards
      .givenAnAccount(1, 'Ada')
      .givenAnAccount(2, 'Grace')
      .givenTheProgress(1, 'hexa-lines', {
        score: 500,
        levels: [{ levelId: 'lines-01', stars: 1, moves: 10, elapsedMs: 40_000 }],
      })
      .givenTheProgress(2, 'hexa-lines', {
        score: 300,
        levels: [{ levelId: 'lines-01', stars: 2, moves: 10, elapsedMs: 40_000 }],
      });

    await boards.whenReadingTheBoardsOf('hexa-lines');

    boards.thenTheBoardsAre({
      highScores: [
        { rank: 1, player: 1, username: 'Ada', score: 500 },
        { rank: 2, player: 2, username: 'Grace', score: 300 },
      ],
      standings: [
        { rank: 1, player: 2, username: 'Grace', stars: 2, levels: 1 },
        { rank: 2, player: 1, username: 'Ada', stars: 1, levels: 1 },
      ],
    });
  });

  // LDB-22 (S3-03): the standings rank by the totals of the level results
  // alone. The player with the higher high score has fewer stars, so that
  // player ranks second in the standings and first on the board of scores.
  it('should_rank_the_standings_without_the_high_score_when_the_player_with_the_higher_score_has_fewer_stars', async () => {
    boards
      .givenTheProgress(1, 'hexa-fit', {
        score: 9_000,
        levels: [{ levelId: 'fit-01', stars: 1, moves: 10, elapsedMs: 40_000 }],
      })
      .givenTheProgress(2, 'hexa-fit', {
        score: 10,
        levels: [{ levelId: 'fit-01', stars: 3, moves: 10, elapsedMs: 40_000 }],
      });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      highScores: [
        { rank: 1, player: 1, score: 9_000 },
        { rank: 2, player: 2, score: 10 },
      ],
      standings: [
        { rank: 1, player: 2, stars: 3, levels: 1 },
        { rank: 2, player: 1, stars: 1, levels: 1 },
      ],
    });
  });
});
