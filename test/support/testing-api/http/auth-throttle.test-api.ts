import { TEST_PASSWORD } from '../../http/sign-in.js';
import { AuthEndpointTestApi } from './auth-endpoint.test-api.js';

// What a client sees of one answer of sign-up or sign-in.
const STATUS_OF = { created: 201, unauthorized: 401, 'too many requests': 429 };

export type RateLimitedAnswer = keyof typeof STATUS_OF;

// The window of the rate limit, in seconds.
const WINDOW_SECONDS = 60;

// Testing API of the rate limit of sign-up and sign-in (API-FR-01, #170).
// Every request comes from one client, unless a proxy names another address.
export class AuthThrottleTestApi extends AuthEndpointTestApi {
  // The number of requests of one client to each route in one minute.
  givenTheRateLimit(requests: number): this {
    return this.configure({ authRateLimit: String(requests) });
  }

  // The configuration sets no limit, so the default applies.
  givenNoRateLimitIsSet(): this {
    return this.configure({ authRateLimit: null });
  }

  // One proxy stands in front of the API (#264).
  givenOneTrustedProxy(): this {
    return this.configure({ trustProxy: '1' });
  }

  // The client already got a 429 of sign-in.
  givenARefusedSignIn(username: string): this {
    return this.givenAnAnswer(429, this.signIn(username, TEST_PASSWORD));
  }

  // One client signs up once with each name.
  async whenSigningUpEach(usernames: readonly string[]): Promise<this> {
    return this.when(...usernames.map((username) => this.signUp(username, TEST_PASSWORD)));
  }

  async whenSigningInTimes(times: number, username: string): Promise<this> {
    return this.when(...Array(times).fill(this.signIn(username, TEST_PASSWORD)));
  }

  // One sign-in for each value of the X-Forwarded-For header.
  async whenSigningInForwardedFor(...addresses: readonly string[]): Promise<this> {
    return this.when(
      ...addresses.map((address) => ({
        ...this.signIn('ada', TEST_PASSWORD),
        headers: { 'X-Forwarded-For': address },
      })),
    );
  }

  // The signed-in player asks for a protected route and for the public one.
  async whenAskingForTheOtherRoutes(username: string): Promise<this> {
    return this.when(
      { method: 'get', path: '/v1/auth/me', by: username },
      { method: 'get', path: '/v1/health' },
    );
  }

  thenTheAnswersAre(answers: readonly RateLimitedAnswer[]): void {
    expect(this.statuses()).toEqual(answers.map((answer) => STATUS_OF[answer]));
  }

  thenBothRoutesAnswerOk(): void {
    expect(this.statuses()).toEqual([200, 200]);
  }

  thenTheAnswerIsTooManyRequests(): void {
    this.thenTheErrorIs(429, 'Too Many Requests', 'Too many requests. Try again later.');
  }

  // The seconds to wait are in the window.
  thenTheClientMustWaitWithinTheWindow(): void {
    this.expectSecondsWithinTheWindow(this.answer().headers['retry-after']);
  }

  // Each answer names the limit and the requests that the client has left.
  thenTheAnswersCountDown(limit: number, remaining: readonly number[]): void {
    const headers = this.answers().map((answer) => [
      answer.headers['x-ratelimit-limit'],
      answer.headers['x-ratelimit-remaining'],
    ]);
    expect(headers).toEqual(remaining.map((left) => [String(limit), String(left)]));
  }

  // Each answer names the seconds until the count starts again.
  thenEachAnswerNamesAResetWithinTheWindow(): void {
    for (const { headers } of this.answers()) {
      this.expectSecondsWithinTheWindow(headers['x-ratelimit-reset']);
    }
  }

  private statuses(): number[] {
    return this.answers().map((answer) => answer.status);
  }

  private expectSecondsWithinTheWindow(header: unknown): void {
    const seconds = Number(header);
    expect(Number.isInteger(seconds)).toBe(true);
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(WINDOW_SECONDS);
  }
}
