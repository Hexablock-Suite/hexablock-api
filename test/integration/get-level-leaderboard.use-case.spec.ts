import { createTestDatabase, type TestDatabase } from '../support/test-database.js';
import { GetLevelLeaderboardIntegrationTestApi } from '../support/testing-api/get-level-leaderboard.integration.test-api.js';

// One PGlite database serves the whole file, because the start of a PGlite
// database takes about one second. Each when step empties the tables first.
let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.close();
});

// API-FR-03 with the real DrizzleLeaderboardReader and the real
// DrizzleLevelRepository on in-memory PGlite (statement §3.6). The reader
// filters the results by gameId and by levelId, so the rule runs only with
// the real reader (#321). The level repository decides which levels the API
// holds, so a rule about a stored row runs only with the real repository
// (#320).
describe('GetLevelLeaderboardUseCase with the real reader (API-FR-03)', () => {
  let board: GetLevelLeaderboardIntegrationTestApi;

  beforeEach(() => {
    board = new GetLevelLeaderboardIntegrationTestApi(database.db);
  });

  // LDB-16 (statement §5.2.3): a result of another level of the same game
  // and a result of the same levelId in another game give no row.
  it('should_list_only_the_results_of_the_asked_level_when_two_levels_and_two_games_have_results', async () => {
    board
      .givenTheProgress(1, 'hexa-fit', {
        levels: [{ levelId: 'fit-01', stars: 1, moves: 10, elapsedMs: 40_000 }],
      })
      .givenTheProgress(2, 'hexa-fit', {
        levels: [{ levelId: 'fit-02', stars: 3, moves: 5, elapsedMs: 10_000 }],
      })
      .givenTheProgress(3, 'hexa-sort', {
        levels: [{ levelId: 'fit-01', stars: 3, moves: 5, elapsedMs: 10_000 }],
      });

    await board.whenReadingTheBoardOf('hexa-fit', 'fit-01');

    board.thenTheBoardIs([
      { rank: 1, player: 1, levelId: 'fit-01', stars: 1, moves: 10, elapsedMs: 40_000 },
    ]);
  });

  // LDB-21 (API-FR-03, #146): a stored level row that breaks a rule is
  // still a level that the API holds. It has no result, so its board is
  // empty.
  it('should_give_an_empty_board_when_the_stored_level_row_is_broken', async () => {
    board.givenAStoredLevelRowWithABrokenSection('fit-02');

    await board.whenReadingTheBoardOf('hexa-fit', 'fit-02');

    board.thenTheBoardIs([]);
  });
});
