import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { users } from '../src/adapters/persistence/schema.js';
import { createTestApp, TEST_JWT_SECRET, type TestApp } from './support/http/test-app.js';

// API-FR-01 and statement §3.6: the happy path of sign-up and of sign-in with
// JWT. The use case tests hold the account rules.
const USERNAME = 'ada';
const PASSWORD = 'correct horse battery';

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
