import { randomBytes, scrypt } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import type { UserRow } from '../../../../src/adapters/persistence/user-row.mapper.js';
import { TEST_JWT_SECRET } from '../../auth/test-jwt-secret.js';
import { TEST_PASSWORD } from '../../http/sign-in.js';
import { EndpointTestApi, type HttpCall } from './endpoint.test-api.js';

const CURRENT_USER = '/v1/auth/me';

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

// Testing API of sign-up, sign-in and the signed-in user (API-FR-01).
export class AuthEndpointTestApi extends EndpointTestApi {
  // The account exists, and nobody signed in with it yet.
  givenAnAccount(username: string): this {
    return this.givenAnAnswer(201, this.signUp(username, TEST_PASSWORD));
  }

  // The account exists, and its stored hash keeps the old cost with p=1.
  givenAnAccountWithAHashOfTheOldCost(username: string): this {
    this.givenAnAccount(username);
    return this.given(async () => {
      const { users } = (await this.testApp()).stores;
      const stored = users.all().find((row) => row.username === username);
      if (stored === undefined) {
        throw new Error(`The store holds no account of ${username}.`);
      }
      users.storeRow({ ...stored, passwordHash: await hashWithP1(TEST_PASSWORD) });
    });
  }

  async whenSigningUp(username: string, password = TEST_PASSWORD): Promise<this> {
    return this.when(this.signUp(username, password));
  }

  async whenSigningIn(username: string, password = TEST_PASSWORD): Promise<this> {
    return this.when(this.signIn(username, password));
  }

  // The signed-in player asks who the token names. `scheme` is the text
  // before the token in the Authorization header.
  async whenAskingForTheCurrentUser(username: string, scheme = 'Bearer '): Promise<this> {
    return this.when({ method: 'get', path: CURRENT_USER, by: username, scheme });
  }

  async whenAskingForTheCurrentUserWithNoToken(): Promise<this> {
    return this.when({ method: 'get', path: CURRENT_USER });
  }

  thenTheAnswerIsCreatedWithNoBody(): void {
    this.thenTheAnswerIs(201, {});
  }

  // The body holds one field, the session token.
  thenTheAnswerHoldsOnlyASessionToken(): void {
    const answer = this.answer();
    expect(answer.status).toBe(200);
    expect(Object.keys(answer.body)).toEqual(['accessToken']);
  }

  // The API signed the token with its secret, and the token names the stored
  // account.
  thenTheSessionTokenNamesTheAccountOf(username: string): void {
    const { accessToken } = this.answer().body as { accessToken: string };
    const payload = new JwtService({ secret: TEST_JWT_SECRET }).verify<{ sub: string }>(
      accessToken,
    );
    expect(payload.sub).toBe(this.rowOf(username).id);
  }

  thenTheAnswerIsTheUserIdOf(username: string): void {
    this.thenTheAnswerIs(200, { userId: this.playerOf(username).userId });
  }

  // The store holds exactly these accounts, in the order of the sign-ups.
  thenTheStoredAccountsAre(usernames: readonly string[]): void {
    const rows = this.stores().users.all();
    expect(rows.map((row) => row.username)).toEqual(usernames);
  }

  thenTheStoredHashOfTheAccountHolds(username: string, start: RegExp): void {
    expect(this.rowOf(username).passwordHash).toMatch(start);
  }

  thenTheStoredHashOfTheAccountDoesNotHold(username: string, text: string): void {
    expect(this.rowOf(username).passwordHash).not.toContain(text);
  }

  protected signUp(username: string, password: string): HttpCall {
    return { method: 'post', path: '/v1/auth/register', body: { username, password } };
  }

  protected signIn(username: string, password: string): HttpCall {
    return { method: 'post', path: '/v1/auth/login', body: { username, password } };
  }

  private rowOf(username: string): UserRow {
    const row = this.stores()
      .users.all()
      .find((stored) => stored.username === username);
    if (row === undefined) {
      throw new Error(`The store holds no account of ${username}.`);
    }
    return row;
  }
}
