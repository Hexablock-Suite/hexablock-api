import request from 'supertest';
import { DrizzleLeaderboardReader } from '../src/adapters/persistence/drizzle-leaderboard-reader.js';
import { signIn as signInTo, type SignedInUser } from './support/http/sign-in.js';
import { storeLevels } from './support/http/stored-levels.js';
import { createTestApp, type TestApp } from './support/http/test-app.js';
import { levelJson } from './support/level-format.js';

// API-FR-03: a global leaderboard per gameId and, for Fit and Sort, a
// leaderboard per level. S3-09: both routes need an active session.
// API-FR-06: every error has the shared ErrorDto body. The routes, the rank
// and the page size come from the decision recorded on #83. The board of a
// level answers 404 when the level definitions do not hold the level (#146),
// so the filter test stores the levels whose boards it asks.
const FIT_01 = { levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 45000 };
const FIT_02 = { levelId: 'fit-02', stars: 2, moves: 20, elapsedMs: 60000 };

describe('leaderboard endpoints (API-FR-03, API-FR-06)', () => {
  let testApp: TestApp;

  beforeEach(async () => {
    testApp = await createTestApp();
  });

  afterEach(async () => {
    await testApp.close();
  });

  const server = () => testApp.app.getHttpServer();

  const signIn = (username: string) => signInTo(server(), username);

  const sync = (player: SignedInUser, body: object) =>
    request(server())
      .post('/v1/progress')
      .set('Authorization', `Bearer ${player.token}`)
      .send(body);
  const board = (player: SignedInUser, path: string) =>
    request(server()).get(path).set('Authorization', `Bearer ${player.token}`);

  // The #19 check: the board of a level holds only the results of that level
  // of that game, and the global board of a game holds only that game.
  it('should_filter_by_game_and_by_level_when_players_sync_two_games_and_two_levels', async () => {
    const ada = await signIn('ada');
    const grace = await signIn('grace');
    const linus = await signIn('linus');
    await storeLevels(
      testApp,
      levelJson('hexa-fit', 'fit-01'),
      levelJson('hexa-fit', 'fit-02'),
      levelJson('hexa-sort', 'fit-01'),
    );
    await sync(ada, { gameId: 'hexa-fit', results: [FIT_01, FIT_02] });
    await sync(grace, { gameId: 'hexa-fit', results: [{ ...FIT_01, moves: 10 }] });
    await sync(linus, { gameId: 'hexa-sort', results: [{ ...FIT_01, stars: 1 }] });
    await sync(linus, { gameId: 'hexa-lines', score: 120 });

    const level01 = await board(ada, '/v1/leaderboard/hexa-fit/levels/fit-01');
    const level02 = await board(ada, '/v1/leaderboard/hexa-fit/levels/fit-02');
    const fit = await board(ada, '/v1/leaderboard/hexa-fit');
    const lines = await board(ada, '/v1/leaderboard/hexa-lines');

    expect(level01.status).toBe(200);
    expect(level01.body).toEqual({
      gameId: 'hexa-fit',
      levelId: 'fit-01',
      entries: [
        { rank: 1, userId: grace.userId, username: 'grace', stars: 3, moves: 10, elapsedMs: 45000 },
        { rank: 2, userId: ada.userId, username: 'ada', stars: 3, moves: 12, elapsedMs: 45000 },
      ],
    });
    expect(level02.status).toBe(200);
    expect(level02.body).toEqual({
      gameId: 'hexa-fit',
      levelId: 'fit-02',
      entries: [
        { rank: 1, userId: ada.userId, username: 'ada', stars: 2, moves: 20, elapsedMs: 60000 },
      ],
    });
    expect(fit.status).toBe(200);
    expect(fit.body).toEqual({
      gameId: 'hexa-fit',
      highScores: [],
      standings: [
        {
          rank: 1,
          userId: ada.userId,
          username: 'ada',
          stars: 5,
          levelsCompleted: 2,
          moves: 32,
          elapsedMs: 105000,
        },
        {
          rank: 2,
          userId: grace.userId,
          username: 'grace',
          stars: 3,
          levelsCompleted: 1,
          moves: 10,
          elapsedMs: 45000,
        },
      ],
    });
    expect(lines.status).toBe(200);
    expect(lines.body).toEqual({
      gameId: 'hexa-lines',
      highScores: [{ rank: 1, userId: linus.userId, username: 'linus', highScore: 120 }],
      standings: [],
    });
  });

  // The mapper of the border builds the GameId and the LevelId. A value that
  // breaks its rule stops there, so the request reaches no reader method.
  it('should_return_bad_request_error_body_and_read_nothing_when_a_path_value_breaks_its_rule', async () => {
    const ada = await signIn('ada');
    const reads = [
      vi.spyOn(DrizzleLeaderboardReader.prototype, 'levelResults'),
      vi.spyOn(DrizzleLeaderboardReader.prototype, 'highScores'),
      vi.spyOn(DrizzleLeaderboardReader.prototype, 'standings'),
    ];

    const global = await board(ada, '/v1/leaderboard/Hexa%20Fit');
    const level = await board(ada, '/v1/leaderboard/Hexa%20Fit/levels/fit-01');
    const blankLevel = await board(ada, '/v1/leaderboard/hexa-fit/levels/%20');
    const calls = reads.reduce((sum, read) => sum + read.mock.calls.length, 0);
    reads.forEach((read) => read.mockRestore());

    const gameProblem = 'gameId must be a lowercase slug of 1 to 64 characters, got "Hexa Fit".';
    expect(global.status).toBe(400);
    expect(global.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: [gameProblem],
      path: '/v1/leaderboard/Hexa%20Fit',
    });
    expect(level.status).toBe(400);
    expect(level.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: [gameProblem],
      path: '/v1/leaderboard/Hexa%20Fit/levels/fit-01',
    });
    expect(blankLevel.status).toBe(400);
    expect(blankLevel.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: [
        'levelId must be a non-blank string of 1 to 64 characters with no control character.',
      ],
      path: '/v1/leaderboard/hexa-fit/levels/%20',
    });
    expect(calls).toBe(0);
  });
});
