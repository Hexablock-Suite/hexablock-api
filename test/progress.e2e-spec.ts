import { eq } from 'drizzle-orm';
import request from 'supertest';
import { progress } from '../src/adapters/persistence/schema.js';
import { signIn as signInTo } from './support/http/sign-in.js';
import { storeLevels } from './support/http/stored-levels.js';
import { createTestApp, type TestApp } from './support/http/test-app.js';
import { levelJson } from './support/level-format.js';

// API-FR-02: the rules of the HTTP border for the values of a sync (PRG-28
// and PRG-29 of docs/architecture/classes.md). A value that breaks its rule
// gets 400 with the ErrorDto body of API-FR-06, and the API stores nothing of
// it. The use case tests hold the rules of the progress.
const FIT_LEVEL = { levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 45000 };

describe('progress endpoints (API-FR-02, API-FR-06)', () => {
  let testApp: TestApp;

  beforeEach(async () => {
    testApp = await createTestApp();
    // A result needs its stored level (#135).
    await storeLevels(testApp, levelJson('hexa-fit', 'fit-01'), levelJson('hexa-fit', 'fit-02'));
  });

  afterEach(async () => {
    await testApp.close();
  });

  const server = () => testApp.app.getHttpServer();

  const signIn = (username: string) => signInTo(server(), username);

  const sync = (token: string, body: object) =>
    request(server()).post('/v1/progress').set('Authorization', `Bearer ${token}`).send(body);
  const read = (token: string, gameId: string) =>
    request(server()).get(`/v1/progress/${gameId}`).set('Authorization', `Bearer ${token}`);

  it('should_return_bad_request_error_body_and_keep_entry_when_score_breaks_its_rule', async () => {
    const { token } = await signIn('ada');
    await sync(token, { gameId: 'hexa-lines', score: 120 });

    const response = await sync(token, { gameId: 'hexa-lines', score: -1 });
    const readBack = await read(token, 'hexa-lines');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: ['score must be a non-negative integer, got -1.'],
      path: '/v1/progress',
    });
    expect(readBack.body.highScore).toBe(120);
  });

  it('should_return_a_body_without_user_id_when_a_progress_is_synced_and_read', async () => {
    const { token } = await signIn('ada');

    const synced = await sync(token, { gameId: 'hexa-fit', results: [FIT_LEVEL] });
    const readBack = await read(token, 'hexa-fit');

    const fields = ['gameId', 'highScore', 'results', 'updatedAt'];
    expect(Object.keys(synced.body).sort()).toEqual(fields);
    expect(Object.keys(readBack.body).sort()).toEqual(fields);
    expect(readBack.body).toEqual(synced.body);
  });

  const storedRows = (userId: string) =>
    testApp.database.db.select().from(progress).where(eq(progress.userId, userId));

  it('should_return_bad_request_error_body_and_save_nothing_when_a_level_result_breaks_its_rule', async () => {
    const { token, userId } = await signIn('ada');

    const response = await sync(token, {
      gameId: 'hexa-fit',
      score: 120,
      results: [FIT_LEVEL, { ...FIT_LEVEL, levelId: 'fit-02', stars: -2 }],
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: ['stars must be a non-negative integer of at most 2147483647, got -2.'],
      path: '/v1/progress',
    });
    expect(await storedRows(userId)).toEqual([]);
  });
});
