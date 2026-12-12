import { JwtTokenIssuer } from '../../../src/adapters/jwt/jwt-token-issuer.js';
import { UserRowMapper } from '../../../src/adapters/persistence/user-row.mapper.js';
import { LoggingAspect } from '../../../src/application/aspects/logging-aspect.js';
import {
  type AuthenticateToken,
  AuthenticateTokenUseCase,
  type TokenProblem,
} from '../../../src/application/auth/authenticate-token.use-case.js';
import type { UseCaseLogEntry } from '../../../src/application/ports/logger.js';
import type { TokenIssuer } from '../../../src/application/ports/token-issuer.js';
import type { Result } from '../../../src/domain/shared/result.js';
import type { User } from '../../../src/domain/user/user.js';
import type { UserId } from '../../../src/domain/shared/user-id.js';
import { createJwtService } from '../../../src/infrastructure/auth/auth-config.js';
import { InMemoryUserRepository, PrefixTokenIssuer } from '../auth/fakes.js';
import { TEST_JWT_SECRET } from '../auth/test-jwt-secret.js';
import { FakeStopwatch } from '../fake-stopwatch.js';
import { UserMother } from '../object-mother/user-mother.js';
import { testUserId } from '../user-ids.js';
import { RecordingLogger } from './recording-logger.js';
import { WhenOutcome } from './when-outcome.js';

// The system time when the token issuer of the app signs a token. It falls
// on a whole second, because a JWT counts time in seconds.
const ISSUE_TIME = new Date('2026-12-01T10:00:00Z');

// A secret of 32 characters that the app does not hold. A token that it
// signs is forged for the token issuer of the app (SES-02).
const ANOTHER_JWT_SECRET = 'another-secret-that-the-app-does-not-hold';

// Testing API of AuthenticateTokenUseCase (API-FR-01), alone or inside
// LoggingAspect as AppModule wires it. It builds the use case and its test
// doubles, and the doubles stay private: a test names no double. A then step
// fails when no when step ran.
export class AuthenticateTokenTestApi {
  private readonly users = new InMemoryUserRepository();
  private tokens: TokenIssuer = new PrefixTokenIssuer();
  private readonly logger = new RecordingLogger();
  private readonly outcome = new WhenOutcome<Result<UserId, TokenProblem>>();

  givenAStoredUser(user: User): this {
    this.users.storeRow(UserRowMapper.toRow(user));
    return this;
  }

  // The token issuer of AppModule: JwtTokenIssuer over createJwtService(),
  // which sets the lifetime of a token (API-FR-01, #170).
  givenTheTokenIssuerOfTheApp(): this {
    this.tokens = new JwtTokenIssuer(createJwtService(TEST_JWT_SECRET));
    return this;
  }

  // Sends a valid token of user n, as the token issuer signs it.
  async whenAuthenticatingTheTokenOfUser(n: number): Promise<this> {
    return this.whenAuthenticating(`token-for:${testUserId(n)}`);
  }

  // The token issuer of the app, built over another secret, signs a token of
  // the first stored user (SES-02).
  async whenAuthenticatingATokenOfTheStoredUserSignedWithAnotherSecret(): Promise<this> {
    const forger = new JwtTokenIssuer(createJwtService(ANOTHER_JWT_SECRET));
    return this.whenAuthenticating(forger.issue(this.firstStoredUser()));
  }

  // Sends a token of user n with no signature: its header names the
  // algorithm "none", and its signature part is empty (SES-02).
  async whenAuthenticatingAnUnsignedTokenOfUser(n: number): Promise<this> {
    const part = (value: object): string =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const token = `${part({ alg: 'none', typ: 'JWT' })}.${part({ sub: testUserId(n) })}.`;
    return this.whenAuthenticating(token);
  }

  async whenAuthenticating(token: string): Promise<this> {
    await this.outcome.record(() => this.authenticate().execute(token));
    return this;
  }

  // The token issuer signs a token of the first stored user at ISSUE_TIME.
  // The system time then moves on by the age of the token, in seconds, and
  // the use case checks the token. The JWT library reads that system time.
  // The real time comes back after the check.
  async whenAuthenticatingATokenOfTheStoredUserAged(ageSeconds: number): Promise<this> {
    vi.useFakeTimers({ toFake: ['Date'], now: ISSUE_TIME });
    try {
      const token = this.tokens.issue(this.firstStoredUser());
      vi.setSystemTime(ISSUE_TIME.getTime() + ageSeconds * 1000);
      await this.outcome.record(() => this.authenticate().execute(token));
    } finally {
      vi.useRealTimers();
    }
    return this;
  }

  // AuthenticateToken binds UseCase, so LoggingAspect wraps it under its own
  // name (decisions 7 and 10).
  async whenAuthenticatingThroughTheLoggingAspect(token: string): Promise<this> {
    const aspect = new LoggingAspect(
      this.authenticate(),
      'AuthenticateToken',
      this.logger,
      new FakeStopwatch(),
    );
    await this.outcome.record(() => aspect.execute(token));
    return this;
  }

  thenTheTokenNamesUser(n: number): void {
    expect(this.outcome.value()).toEqual({ ok: true, value: UserMother.id(n) });
  }

  thenTheTokenIsInvalid(): void {
    expect(this.outcome.value()).toEqual({ ok: false, error: { kind: 'invalid-token' } });
  }

  thenTheLogEntriesAre(entries: readonly UseCaseLogEntry[]): void {
    this.outcome.ran();
    expect(this.logger.entries).toEqual(entries);
  }

  thenNoLogEntryHolds(text: string): void {
    this.outcome.ran();
    expect(JSON.stringify(this.logger.entries)).not.toContain(text);
  }

  private firstStoredUser(): User {
    return UserRowMapper.toEntity(this.users.all()[0]);
  }

  private authenticate(): AuthenticateToken {
    return new AuthenticateTokenUseCase(this.tokens, this.users);
  }
}
