import { randomBytes, scrypt } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { users } from '../src/adapters/persistence/schema.js';
import { createTestApp, TEST_JWT_SECRET, type TestApp } from './support/http/test-app.js';

// API-FR-01 and statement §3.6: the happy path of sign-up and of sign-in with
// JWT. The use case tests hold the account rules.
const USERNAME = 'ada';
const PASSWORD = 'correct horse battery';

// A hash that an older version of the API stored: the scrypt cost of
// node:crypto's default, with p=1 (#368).
async function hashWithP1(plain: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await new Promise<Buffer>((resolve, reject) => {
    scrypt(plain, salt, 64, { N: 16384, r: 8, p: 1 }, (error, derived) =>
      error ? reject(error) : resolve(derived),
    );
  });
  return ['scrypt', 16384, 8, 1, salt.toString('base64url'), key.toString('base64url')].join('$');
}

describe('auth endpoints (API-FR-01)', () => {
  let testApp: TestApp;

  beforeEach(async () => {
    testApp = await createTestApp();
  });

  afterEach(async () => {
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

  it('should_store_a_hash_with_the_owasp_cost_when_user_registers', async () => {
    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });

    const [stored] = await testApp.database.db.select().from(users);

    expect(stored.passwordHash).toMatch(/^scrypt\$16384\$8\$5\$/);
  });

  it('should_return_jwt_when_the_stored_hash_keeps_the_old_cost_with_p_1', async () => {
    await post('/v1/auth/register', { username: USERNAME, password: PASSWORD });
    await testApp.database.db
      .update(users)
      .set({ passwordHash: await hashWithP1(PASSWORD) })
      .where(eq(users.username, USERNAME));

    const accepted = await post('/v1/auth/login', { username: USERNAME, password: PASSWORD });
    const rejected = await post('/v1/auth/login', { username: USERNAME, password: 'wrong horse' });

    expect(accepted.status).toBe(200);
    expect(Object.keys(accepted.body)).toEqual(['accessToken']);
    expect(rejected.status).toBe(401);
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
});
