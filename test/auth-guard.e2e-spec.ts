import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { levels, progress } from '../src/adapters/persistence/schema.js';
import { SequenceUserIdGenerator } from './support/auth/fakes.js';
import { signIn } from './support/http/sign-in.js';
import { createTestApp, TEST_JWT_SECRET, type TestApp } from './support/http/test-app.js';
import { testUserId } from './support/user-ids.js';

// API-FR-01: a protected endpoint answers 200 with a valid token and 401
// without one. API-FR-06: the 401 has the shared ErrorDto body. The other
// cases pin the HTTP border: a value with no text gives no 500. The aspect
// tests hold the other rules of the session.
const USERNAME = 'ada';
const PASSWORD = 'correct horse battery';
const PROTECTED_PATH = '/v1/auth/me';
// A sync body whose stars value names toString, so String() throws on it.
const VALUE_WITH_NO_TEXT = {
  gameId: 'hexa-fit',
  results: [{ levelId: 'fit-01', stars: { toString: 1 }, moves: 1, elapsedMs: 1 }],
};
// A level body whose gameId holds a list nested 20000 deep, about 40 kB. The
// list is in an object with a numeric key, so JSON.stringify() overflows the
// stack on it. The test sends the JSON text, because the HTTP client of the
// test cannot write that value either.
const DEEP_GAME_ID_LEVELS = `{"levels":[{"gameId":{"0":0,"a":${'['.repeat(20_000)}${']'.repeat(20_000)}}}]}`;

function unauthorizedBody(message: string) {
  return { statusCode: 401, error: 'Unauthorized', message, details: [], path: PROTECTED_PATH };
}

describe('session token check (API-FR-01, API-FR-06)', () => {
  let testApp: TestApp;

  beforeEach(async () => {
    testApp = await createTestApp();
  });

  afterEach(async () => {
    await testApp.close();
  });

  const server = () => testApp.app.getHttpServer();
  const callProtected = (authorization?: string) => {
    const call = request(server()).get(PROTECTED_PATH);
    return authorization === undefined ? call : call.set('Authorization', authorization);
  };

  it('should_return_signed_in_user_when_token_from_login_is_sent', async () => {
    await request(server())
      .post('/v1/auth/register')
      .send({ username: USERNAME, password: PASSWORD });
    const login = await request(server())
      .post('/v1/auth/login')
      .send({ username: USERNAME, password: PASSWORD });
    const userId = new JwtService({ secret: TEST_JWT_SECRET }).decode<{ sub: string }>(
      login.body.accessToken,
    ).sub;

    const response = await callProtected(`Bearer ${login.body.accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ userId });
  });

  // RFC 7235 section 2.1: the scheme has any letter case, and one or more
  // spaces come before the token (SES-14).
  it.each([
    ['two spaces before the token', 'Bearer  '],
    ['the scheme in lower case', 'bearer '],
  ])(
    'should_return_signed_in_user_when_the_bearer_header_has_another_valid_form: %s',
    async (_form, prefix) => {
      const { token, userId } = await signIn(server(), USERNAME);

      const response = await callProtected(`${prefix}${token}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ userId });
    },
  );

  it('should_return_unauthorized_error_body_when_token_is_missing', async () => {
    const response = await callProtected();

    expect(response.status).toBe(401);
    expect(response.body).toEqual(unauthorizedBody('Missing bearer token'));
  });

  // The mapper reads the input before the session check (#331). So it must
  // throw on no value: a call with no token still gets the 401.
  it('should_return_unauthorized_error_body_when_a_call_with_no_token_brings_a_value_with_no_text', async () => {
    const response = await request(server()).post('/v1/progress').send(VALUE_WITH_NO_TEXT);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      ...unauthorizedBody('Missing bearer token'),
      path: '/v1/progress',
    });
  });

  it('should_return_bad_request_error_body_and_store_nothing_when_a_signed_in_sync_brings_a_value_with_no_text', async () => {
    const { token } = await signIn(server(), USERNAME);

    const response = await request(server())
      .post('/v1/progress')
      .set('Authorization', `Bearer ${token}`)
      .send(VALUE_WITH_NO_TEXT);

    expect(response.status).toBe(400);
    expect(response.body.details).toEqual([
      'stars must be a non-negative integer of at most 2147483647, got a value with no text.',
    ]);
    expect(await testApp.database.db.select().from(progress)).toHaveLength(0);
  });

  it('should_return_unauthorized_error_body_when_a_level_update_with_no_token_brings_a_game_id_too_deep_for_text', async () => {
    const response = await request(server())
      .put('/v1/levels')
      .set('Content-Type', 'application/json')
      .send(DEEP_GAME_ID_LEVELS);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      ...unauthorizedBody('Missing bearer token'),
      path: '/v1/levels',
    });
  });

  it('should_return_bad_request_error_body_and_store_nothing_when_a_level_editor_update_brings_a_game_id_too_deep_for_text', async () => {
    // The first account of this app is the only level editor.
    await testApp.close();
    testApp = await createTestApp([], {
      userIds: new SequenceUserIdGenerator(),
      levelEditorIds: [testUserId(1)],
    });
    const { token } = await signIn(server(), USERNAME);

    const response = await request(server())
      .put('/v1/levels')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send(DEEP_GAME_ID_LEVELS);

    expect(response.status).toBe(400);
    expect(response.body.details).toEqual([
      'levels[0]: gameId must be a lowercase slug of 1 to 64 characters, got a value with no text.',
    ]);
    expect(await testApp.database.db.select().from(levels)).toHaveLength(0);
  });
});
