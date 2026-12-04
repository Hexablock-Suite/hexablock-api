import request from 'supertest';
import { users } from '../src/adapters/persistence/schema.js';
import { PASSWORD_HASHER, type PasswordHasher } from '../src/application/ports/password-hasher.js';
import { createTestApp, type TestApp } from './support/http/test-app.js';

// API-FR-01, #170: sign-up and sign-in have a rate limit for each client.
// AUTH_RATE_LIMIT sets the number of requests of one client to each of the
// two routes in one minute. A request over the limit answers 429 before any
// use case runs, so it costs no hash work and stores nothing.
// TRUST_PROXY holds the number of proxy hops in front of the API (#264). It
// decides which address is the client.
const PASSWORD = 'correct horse battery';
const REGISTER = '/v1/auth/register';
const LOGIN = '/v1/auth/login';
const tooManyRequests = (path: string) => ({
  statusCode: 429,
  error: 'Too Many Requests',
  message: 'Too many requests. Try again later.',
  details: [],
  path,
});

// Each test hashes several passwords with the scrypt cost of production and
// starts a new app, so one test can pass the default 5 s on a busy CI runner.
// The setting holds for this file only: Vitest isolates each test file.
vi.setConfig({ testTimeout: 20_000 });

describe('rate limit of sign-up and sign-in (API-FR-01)', () => {
  let testApp: TestApp;

  afterEach(async () => {
    vi.restoreAllMocks();
    await testApp.close();
  });

  const server = () => testApp.app.getHttpServer();
  const post = (path: string, body: object) => request(server()).post(path).send(body);
  const signInForwardedFor = (addresses: string) =>
    post(LOGIN, { username: 'ada', password: PASSWORD }).set('X-Forwarded-For', addresses);
  const storedNames = async () =>
    (await testApp.database.db.select().from(users)).map((row) => row.username).sort();
  const expectRetryAfterWithinTheWindow = (header: unknown) => {
    const seconds = Number(header);
    expect(Number.isInteger(seconds)).toBe(true);
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(60);
  };

  it('should_answer_429_and_store_no_user_when_a_client_signs_up_more_times_than_the_limit', async () => {
    testApp = await createTestApp([], { authRateLimit: '2' });

    const first = await post(REGISTER, { username: 'ada', password: PASSWORD });
    const second = await post(REGISTER, { username: 'grace', password: PASSWORD });
    const third = await post(REGISTER, { username: 'linus', password: PASSWORD });

    expect([first.status, second.status]).toEqual([201, 201]);
    expect(first.headers['x-ratelimit-limit']).toBe('2');
    expect([
      first.headers['x-ratelimit-remaining'],
      second.headers['x-ratelimit-remaining'],
    ]).toEqual(['1', '0']);
    expectRetryAfterWithinTheWindow(first.headers['x-ratelimit-reset']);
    expect(third.status).toBe(429);
    expect(third.body).toEqual(tooManyRequests(REGISTER));
    expectRetryAfterWithinTheWindow(third.headers['retry-after']);
    expect(await storedNames()).toEqual(['ada', 'grace']);
  });

  it('should_answer_429_without_hash_work_when_a_client_signs_in_more_times_than_the_limit_after_it_reaches_the_sign_up_limit', async () => {
    testApp = await createTestApp([], { authRateLimit: '2' });
    await post(REGISTER, { username: 'ada', password: PASSWORD });
    await post(REGISTER, { username: 'grace', password: PASSWORD });

    const first = await post(LOGIN, { username: 'ada', password: PASSWORD });
    const second = await post(LOGIN, { username: 'grace', password: PASSWORD });
    const hasher = testApp.app.get<PasswordHasher>(PASSWORD_HASHER);
    const verify = vi.spyOn(hasher, 'verify');
    const hash = vi.spyOn(hasher, 'hash');
    const third = await post(LOGIN, { username: 'ada', password: PASSWORD });

    expect([first.status, second.status]).toEqual([200, 200]);
    expect(third.status).toBe(429);
    expect(third.body).toEqual(tooManyRequests(LOGIN));
    expectRetryAfterWithinTheWindow(third.headers['retry-after']);
    expect({ verify: verify.mock.calls.length, hash: hash.mock.calls.length }).toEqual({
      verify: 0,
      hash: 0,
    });
  });

  it('should_answer_the_other_routes_when_the_client_is_over_the_sign_in_limit', async () => {
    testApp = await createTestApp([], { authRateLimit: '1' });
    await post(REGISTER, { username: 'ada', password: PASSWORD });
    const login = await post(LOGIN, { username: 'ada', password: PASSWORD });
    const blocked = await post(LOGIN, { username: 'ada', password: PASSWORD });

    const me = await request(server())
      .get('/v1/auth/me')
      .set('Authorization', `Bearer ${String(login.body.accessToken)}`);
    const health = await request(server()).get('/v1/health');

    expect(blocked.status).toBe(429);
    expect(me.status).toBe(200);
    expect(health.status).toBe(200);
  });

  it('should_answer_429_after_10_sign_ins_when_auth_rate_limit_is_not_set', async () => {
    testApp = await createTestApp([], { authRateLimit: null });

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const response = await post(LOGIN, { username: 'ada', password: PASSWORD });
      statuses.push(response.status);
    }

    expect(statuses).toEqual([...Array<number>(10).fill(401), 429]);
  });

  it('should_count_each_forwarded_client_apart_and_not_an_invented_leftmost_address_when_trust_proxy_is_1', async () => {
    testApp = await createTestApp([], { authRateLimit: '1', trustProxy: '1' });

    const first = await signInForwardedFor('203.0.113.1');
    const other = await signInForwardedFor('203.0.113.2');
    const invented = await signInForwardedFor('198.51.100.9, 203.0.113.1');

    expect([first.status, other.status, invented.status]).toEqual([401, 401, 429]);
  });

  it('should_give_no_new_count_to_a_forwarded_address_when_trust_proxy_is_not_set', async () => {
    testApp = await createTestApp([], { authRateLimit: '1' });

    const first = await signInForwardedFor('203.0.113.1');
    const other = await signInForwardedFor('203.0.113.2');

    expect([first.status, other.status]).toEqual([401, 429]);
  });

  it('should_answer_no_429_when_the_test_harness_signs_in_more_times_than_the_default_limit', async () => {
    testApp = await createTestApp();

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const response = await post(LOGIN, { username: 'ada', password: PASSWORD });
      statuses.push(response.status);
    }

    expect(statuses).toEqual(Array<number>(12).fill(401));
  });
});
