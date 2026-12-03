import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { users } from '../src/adapters/persistence/schema.js';
import { PASSWORD_HASHER, type PasswordHasher } from '../src/application/ports/password-hasher.js';
import { createTestApp, TEST_JWT_SECRET, type TestApp } from './support/http/test-app.js';

// API-FR-01: sign-up and sign-in with JWT. API-FR-06: errors use ErrorDto.
const USERNAME = 'ada';
const PASSWORD = 'correct horse battery';
const MISSING_FIELDS = ['username must be a string', 'password must be a string'];

describe('auth endpoints (API-FR-01)', () => {
  let testApp: TestApp;

  beforeEach(async () => {
    testApp = await createTestApp();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await testApp.close();
  });

  const post = (path: string, body: object) =>
    request(testApp.app.getHttpServer()).post(path).send(body);

  it('should_store_password_hash_when_user_registers', async () => {
    const response = await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({});
    const rows = await testApp.database.db.select().from(users);
    expect(rows).toHaveLength(1);
    expect(rows[0].username).toBe(USERNAME);
    expect(rows[0].passwordHash).not.toContain(PASSWORD);
    expect(rows[0].passwordHash).toMatch(/^scrypt\$/);
  });

  it('should_return_conflict_error_body_when_username_is_taken', async () => {
    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });

    const response = await post('/v1/auth/register', {
      username: USERNAME,
      password: 'other password',
    });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      statusCode: 409,
      error: 'Conflict',
      message: 'Username is already taken',
      details: [],
      path: '/v1/auth/register',
    });
    expect(await testApp.database.db.select().from(users)).toHaveLength(1);
  });

  it('should_return_validation_error_body_when_credentials_break_the_rules', async () => {
    const response = await post('/v1/auth/register', { username: 'a!', password: 'short' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: [
        'username must have 3 to 32 characters: letters, digits, dots, hyphens or underscores',
        'password must have 8 to 128 characters',
      ],
      path: '/v1/auth/register',
    });
    expect(await testApp.database.db.select().from(users)).toHaveLength(0);
  });

  // Four emoji are 8 UTF-16 units but 4 code points (#60).
  it('should_return_validation_error_body_when_password_has_four_emoji', async () => {
    const response = await post('/v1/auth/register', {
      username: USERNAME,
      password: '\u{1F600}'.repeat(4),
    });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: ['password must have 8 to 128 characters'],
      path: '/v1/auth/register',
    });
    expect(await testApp.database.db.select().from(users)).toHaveLength(0);
  });

  it('should_accept_registration_when_password_has_128_emoji_code_points', async () => {
    const password = '\u{1F600}'.repeat(128);

    const registered = await post('/v1/auth/register', { username: USERNAME, password });
    const login = await post('/v1/auth/login', { username: USERNAME, password });

    expect(registered.status).toBe(201);
    expect(registered.body).toEqual({});
    expect(login.status).toBe(200);
    expect(Object.keys(login.body)).toEqual(['accessToken']);
  });

  it('should_return_validation_error_body_when_password_has_129_emoji_code_points', async () => {
    const emoji = await post('/v1/auth/register', {
      username: USERNAME,
      password: '\u{1F600}'.repeat(129),
    });
    const ascii = await post('/v1/auth/register', {
      username: USERNAME,
      password: 'x'.repeat(129),
    });

    expect(emoji.status).toBe(400);
    expect(emoji.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: ['password must have 8 to 128 characters'],
      path: '/v1/auth/register',
    });
    expect(emoji.body).toEqual(ascii.body);
    expect(await testApp.database.db.select().from(users)).toHaveLength(0);
  });

  it('should_return_validation_error_body_when_credentials_are_missing', async () => {
    const response = await post('/v1/auth/register', { username: 7 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: ['username must be a string', 'password must be a string'],
      path: '/v1/auth/register',
    });
    expect(await testApp.database.db.select().from(users)).toHaveLength(0);
  });

  it('should_return_jwt_for_user_when_credentials_are_valid', async () => {
    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });
    const [stored] = await testApp.database.db.select().from(users);

    const response = await post('/v1/auth/login', { username: USERNAME, password: PASSWORD });

    expect(response.status).toBe(200);
    expect(Object.keys(response.body)).toEqual(['accessToken']);
    const payload = new JwtService({ secret: TEST_JWT_SECRET }).verify<{ sub: string }>(
      response.body.accessToken,
    );
    expect(payload.sub).toBe(stored.id);
  });

  it('should_return_unauthorized_error_body_when_password_is_wrong', async () => {
    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });

    const response = await post('/v1/auth/login', {
      username: USERNAME,
      password: 'wrong password',
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Invalid username or password',
      details: [],
      path: '/v1/auth/login',
    });
  });

  // #170: LoggingAspect wraps LoginUseCase, so a failed sign-in leaves one
  // entry under the context LoggingAspect. The entry holds the kind of the
  // failure and no typed value. The spy starts after the sign-up, so it sees
  // only the entry of the sign-in.
  it('should_log_the_failure_kind_and_no_typed_value_when_password_is_wrong', async () => {
    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const response = await post('/v1/auth/login', {
      username: USERNAME,
      password: 'wrong password',
    });

    expect(response.status).toBe(401);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'useCase=Login outcome=failure kind=invalid-credentials elapsedMs=0',
    );
    expect(warn.mock.contexts[0]).toMatchObject({ context: 'LoggingAspect' });
  });

  // #170: each call of an account use case and of GetProgress leaves one
  // entry under the name of its input port. SessionAspect behind GetProgress
  // calls AuthenticateToken, so its entry comes before the entry of
  // GetProgress. A new player has no progress, so GetProgress fails with
  // progress-not-found.
  it('should_log_one_entry_per_use_case_under_its_port_name_when_a_player_signs_up_signs_in_and_reads_progress', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });
    const login = await post('/v1/auth/login', { username: USERNAME, password: PASSWORD });
    const read = await request(testApp.app.getHttpServer())
      .get('/v1/progress/hexa-lines')
      .set('Authorization', `Bearer ${login.body.accessToken}`);

    expect(read.status).toBe(404);
    expect(log.mock.calls).toEqual([
      ['useCase=RegisterUser outcome=success elapsedMs=0'],
      ['useCase=Login outcome=success elapsedMs=0'],
      ['useCase=AuthenticateToken outcome=success elapsedMs=0'],
    ]);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'useCase=GetProgress outcome=failure kind=progress-not-found elapsedMs=0',
    );
  });

  it('should_return_unauthorized_error_body_when_username_is_unknown', async () => {
    const response = await post('/v1/auth/login', { username: 'nobody', password: PASSWORD });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Invalid username or password',
      details: [],
      path: '/v1/auth/login',
    });
  });

  it('should_return_unauthorized_error_body_when_login_password_has_more_than_128_characters', async () => {
    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });

    const response = await post('/v1/auth/login', {
      username: USERNAME,
      password: 'x'.repeat(129),
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Invalid username or password',
      details: [],
      path: '/v1/auth/login',
    });
  });

  // Login answers 401, never 400, so its schema publishes no length rule (#60).
  // Each field of the login body is one case (#184).
  it.each(['username', 'password'])(
    'should_publish_login_body_without_length_rules_when_openapi_document_is_requested',
    async (field) => {
      const response = await request(testApp.app.getHttpServer()).get('/docs-json');

      const property = response.body.components.schemas.LoginDto.properties[field];
      expect(property).toMatchObject({ type: 'string' });
      expect(property).not.toHaveProperty('minLength');
      expect(property).not.toHaveProperty('maxLength');
      expect(property).not.toHaveProperty('pattern');
    },
  );

  // Sign-up keeps the length rules in its own schema. The login schema has
  // only the two fields of the cases above.
  it('should_publish_length_rules_only_in_the_register_body_when_openapi_document_is_requested', async () => {
    const response = await request(testApp.app.getHttpServer()).get('/docs-json');

    const { paths, components } = response.body;
    const bodyOf = (path: string) => paths[path].post.requestBody.content['application/json'];
    expect(bodyOf('/v1/auth/login').schema).toEqual({ $ref: '#/components/schemas/LoginDto' });
    expect(bodyOf('/v1/auth/register').schema).toEqual({
      $ref: '#/components/schemas/CredentialsDto',
    });
    const login = components.schemas.LoginDto;
    expect(login.required).toEqual(['username', 'password']);
    expect(Object.keys(login.properties)).toEqual(['username', 'password']);
    expect(components.schemas.CredentialsDto.properties).toMatchObject({
      username: { minLength: 3, maxLength: 32, pattern: '^[A-Za-z0-9._-]{3,32}$' },
      password: { minLength: 8, maxLength: 128 },
    });
  });

  it('should_return_validation_error_body_when_login_body_is_missing_fields', async () => {
    const response = await post('/v1/auth/login', {});

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Request validation failed',
      details: ['username must be a string', 'password must be a string'],
      path: '/v1/auth/login',
    });
  });

  // A name that differs only in letter case is taken, with the same answer
  // as an exact duplicate (#62). It replaces the two-account rule of #49.
  it('should_return_conflict_error_body_when_username_differs_only_in_case', async () => {
    const lower = await post('/v1/auth/register', { username: 'ada', password: PASSWORD });

    const upper = await post('/v1/auth/register', { username: 'Ada', password: 'other password' });

    expect(lower.status).toBe(201);
    expect(upper.status).toBe(409);
    expect(upper.body).toEqual({
      statusCode: 409,
      error: 'Conflict',
      message: 'Username is already taken',
      details: [],
      path: '/v1/auth/register',
    });
    const rows = await testApp.database.db.select().from(users);
    expect(rows.map((row) => row.username)).toEqual(['ada']);
  });

  // Sign-in looks the user up by the lower-case key, and the stored name
  // keeps the letter case of sign-up (#144).
  it('should_store_username_as_typed_when_the_user_signs_in_with_another_letter_case', async () => {
    const response = await post('/v1/auth/register', { username: 'Ada', password: PASSWORD });
    const login = await post('/v1/auth/login', { username: 'ada', password: PASSWORD });

    expect(response.status).toBe(201);
    expect(login.status).toBe(200);
    const rows = await testApp.database.db.select().from(users);
    expect(rows.map((row) => row.username)).toEqual(['Ada']);
  });

  // Sign-in looks the user up by the same lower-case key that sign-up
  // uses (#144), so `ADA` signs in the stored `ada`.
  it('should_return_jwt_for_the_stored_user_when_login_username_differs_only_in_case', async () => {
    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });
    const [stored] = await testApp.database.db.select().from(users);

    const login = await post('/v1/auth/login', { username: 'ADA', password: PASSWORD });
    const me = await request(testApp.app.getHttpServer())
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`);

    expect(login.status).toBe(200);
    expect(Object.keys(login.body)).toEqual(['accessToken']);
    expect(me.status).toBe(200);
    expect(me.body).toEqual({ userId: stored.id });
  });

  it('should_return_unauthorized_error_body_when_login_username_differs_only_in_case_and_password_is_wrong', async () => {
    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });

    const response = await post('/v1/auth/login', { username: 'ADA', password: 'wrong password' });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Invalid username or password',
      details: [],
      path: '/v1/auth/login',
    });
  });

  // Each sign-in path costs the same hash work, so the answer time does not
  // tell which usernames exist (#96 keeps it). An unknown username runs one
  // verify() against the dummy hash. Only a text longer than any password
  // skips the check. No sign-in path calls hash(). The spies count the calls
  // of the hasher that the app holds, after the sign-up of the row.
  it.each([
    { path: 'valid', username: USERNAME, password: PASSWORD, status: 200, verify: 1, hash: 0 },
    {
      path: 'other letter case',
      username: 'ADA',
      password: PASSWORD,
      status: 200,
      verify: 1,
      hash: 0,
    },
    {
      path: 'wrong password',
      username: USERNAME,
      password: 'wrong password',
      status: 401,
      verify: 1,
      hash: 0,
    },
    {
      path: 'unknown username',
      username: 'nobody',
      password: PASSWORD,
      status: 401,
      verify: 1,
      hash: 0,
    },
    {
      path: 'password too short',
      username: USERNAME,
      password: 'abc',
      status: 401,
      verify: 1,
      hash: 0,
    },
    {
      path: 'password too long',
      username: USERNAME,
      password: 'x'.repeat(129),
      status: 401,
      verify: 0,
      hash: 0,
    },
  ])(
    'should_call_verify_and_hash_the_counted_number_of_times_when_a_sign_in_path_runs',
    async ({ username, password, status, verify, hash }) => {
      await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });
      const hasher = testApp.app.get<PasswordHasher>(PASSWORD_HASHER);
      const verifyCalls = vi.spyOn(hasher, 'verify');
      const hashCalls = vi.spyOn(hasher, 'hash');

      const response = await post('/v1/auth/login', { username, password });

      expect(response.status).toBe(status);
      expect(verifyCalls).toHaveBeenCalledTimes(verify);
      expect(hashCalls).toHaveBeenCalledTimes(hash);
    },
  );

  // A JSON array and a plain text are no JSON object. Each body on each route
  // is one case (#184).
  const sendArray = (path: string) => request(testApp.app.getHttpServer()).post(path).send([]);
  const sendText = (path: string) =>
    request(testApp.app.getHttpServer()).post(path).set('Content-Type', 'text/plain').send('ada');
  it.each([
    { path: '/v1/auth/register', body: 'a json array', send: sendArray },
    { path: '/v1/auth/register', body: 'a plain text', send: sendText },
    { path: '/v1/auth/login', body: 'a json array', send: sendArray },
    { path: '/v1/auth/login', body: 'a plain text', send: sendText },
  ])(
    'should_return_validation_error_body_when_body_is_not_a_json_object',
    async ({ path, send }) => {
      const response = await send(path);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Request validation failed',
        details: MISSING_FIELDS,
        path,
      });
      expect(await testApp.database.db.select().from(users)).toHaveLength(0);
    },
  );

  it('should_return_bad_request_error_body_when_json_body_is_null', async () => {
    const response = await request(testApp.app.getHttpServer())
      .post('/v1/auth/register')
      .set('Content-Type', 'application/json')
      .send('null');

    // The JSON parser rejects a body that is not an object or an array. Its
    // message comes from the JavaScript engine, so the test does not pin it.
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: expect.any(String),
      details: [],
      path: '/v1/auth/register',
    });
    expect(await testApp.database.db.select().from(users)).toHaveLength(0);
  });

  it('should_hide_database_error_when_storing_the_user_fails', async () => {
    // A check constraint makes every insert fail with a code other than
    // unique_violation, as a broken database does.
    await testApp.database.db.execute(
      sql`alter table users add constraint users_reject_all check (false) not valid`,
    );

    const response = await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
      details: [],
      path: '/v1/auth/register',
    });
    expect(await testApp.database.db.select().from(users)).toHaveLength(0);
  });
});
