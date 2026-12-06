import { receiveUserOf, receiveValueOf } from '../../../src/adapters/received.js';
import { LoggingAspect } from '../../../src/application/aspects/logging-aspect.js';
import {
  type Login,
  type LoginProblem,
  LoginUseCase,
} from '../../../src/application/auth/login.use-case.js';
import { RegisterUseCase } from '../../../src/application/auth/register.use-case.js';
import type { SessionToken } from '../../../src/application/auth/session-token.js';
import type { UseCaseLogEntry } from '../../../src/application/ports/logger.js';
import type { PasswordHasher } from '../../../src/application/ports/password-hasher.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { Password } from '../../../src/domain/user/password.js';
import { PasswordAttempt } from '../../../src/domain/user/password-attempt.js';
import { PasswordHash } from '../../../src/domain/user/password-hash.js';
import {
  InMemoryUserRepository,
  PrefixPasswordHasher,
  PrefixTokenIssuer,
  SequenceUserIdGenerator,
} from '../auth/fakes.js';
import { loginRequest, registerRequest } from '../auth/requests.js';
import { FakeStopwatch } from '../fake-stopwatch.js';
import { testUserId } from '../user-ids.js';
import { Arrangements } from './arrangements.js';
import { RecordingLogger } from './recording-logger.js';
import { WhenOutcome } from './when-outcome.js';

// The text of the dummy password of LoginUseCase, as PrefixPasswordHasher hashes it.
const DUMMY_HASH = 'hashed:unknown-user-dummy-password';

// What one build of the use case left: the use case and the passwords that
// the constructor hashed.
interface Built {
  readonly login: Login;
  readonly hashed: readonly Password[];
}

// Testing API of LoginUseCase (API-FR-01). It builds the use case and its
// test doubles, and the doubles stay private: a test names no double. The
// given steps prepare the accounts and the hasher, the when steps build the
// use case or sign in, alone or inside LoggingAspect as AppModule wires it,
// and the then steps check the answer, the calls of the ports and the log
// entries. The ports are the boundary of the hexagon, so a then step
// counts their calls. A then step fails when no when step ran.
export class LoginTestApi {
  private readonly users = new InMemoryUserRepository();
  private readonly prefixHasher = new PrefixPasswordHasher();
  private readonly tokens = new PrefixTokenIssuer();
  private readonly ids = new SequenceUserIdGenerator();
  private readonly hash = vi.spyOn(this.prefixHasher, 'hash');
  private readonly verify = vi.spyOn(this.prefixHasher, 'verify');
  private readonly find = vi.spyOn(this.users, 'findByUsername');
  private readonly issue = vi.spyOn(this.tokens, 'issue');
  private readonly hasherFailure = new Error('the hasher is down');
  private hasher: PasswordHasher = this.prefixHasher;
  private readonly logger = new RecordingLogger();
  private readonly arrangements = new Arrangements();
  private readonly build = new WhenOutcome<Built>();
  private readonly signIn = new WhenOutcome<Result<SessionToken, LoginProblem>>();
  private unhandled: unknown[] = [];
  private typedName: string | undefined;
  private builtOnce: Built | undefined;

  // The account signs up through RegisterUseCase, as a player does.
  givenARegisteredUser(username: string, password: string): this {
    this.arrangements.add(() =>
      new RegisterUseCase(this.users, this.prefixHasher, this.ids).execute(
        registerRequest(username, password),
      ),
    );
    return this;
  }

  // Every check of the hasher rejects with a failure of the hasher.
  givenTheHasherFailsEveryCheck(): this {
    this.verify.mockRejectedValue(this.hasherFailure);
    return this;
  }

  // Every hash rejects, the dummy hash that the constructor starts included.
  // A vi.fn spy handles the promises that it returns, so this hasher is a
  // plain object.
  givenTheHasherFailsEveryHash(): this {
    this.hasher = {
      hash: () => Promise.reject(this.hasherFailure),
      verify: () => Promise.resolve(false),
    };
    return this;
  }

  // The construction of the use case is not a behavior: as a given step, it
  // builds the use case and records the rejections that no code handled.
  givenTheUseCaseIsBuilt(): Promise<this> {
    return this.whenTheUseCaseIsBuilt();
  }

  // Builds the use case, then waits one turn of the event loop. It records
  // each rejection that no code handled in that time.
  async whenTheUseCaseIsBuilt(): Promise<this> {
    const record = (reason: unknown) => this.unhandled.push(reason);
    process.on('unhandledRejection', record);
    try {
      await this.build.record(async () => {
        const built = await this.built();
        await new Promise((resolve) => setTimeout(resolve, 0));
        return built;
      });
    } finally {
      process.off('unhandledRejection', record);
    }
    return this;
  }

  // Signs in with the username and the typed text, as AuthDtoMapper builds
  // them. The use case is built once, before the first sign-in.
  async whenSigningIn(username: string, typed: string): Promise<this> {
    const { login } = await this.built();
    return this.signInWith(login, username, typed);
  }

  // Login binds UseCase, so LoggingAspect wraps it under its own name
  // (decisions 7 and 10).
  async whenSigningInThroughTheLoggingAspect(username: string, typed: string): Promise<this> {
    const { login } = await this.built();
    const aspect = new LoggingAspect(login, 'Login', this.logger, new FakeStopwatch());
    return this.signInWith(aspect, username, typed);
  }

  thenTheSignInGivesTheTokenOfUser(n: number): void {
    expect(this.signIn.value()).toEqual({ ok: true, value: `token-for:${testUserId(n)}` });
  }

  thenTheSignInFailsWithInvalidCredentials(): void {
    expect(this.signIn.value()).toEqual({ ok: false, error: { kind: 'invalid-credentials' } });
  }

  thenTheSignInRejectsWithTheHasherFailure(): void {
    expect(this.signIn.rejection()).toBe(this.hasherFailure);
  }

  // The hasher checked the typed text once, against the dummy hash.
  thenThePasswordWasCheckedOnceAgainstTheDummyHash(typed: string): void {
    this.signIn.ran();
    expect(this.verify).toHaveBeenCalledOnce();
    expect(checksOf(this.verify.mock.calls)).toEqual([[typed, DUMMY_HASH]]);
  }

  // The hasher checked the typed text once, against the very hash that the
  // constructor started: the dummy hash of the unknown user.
  thenTheAttemptWasCheckedOnceAgainstTheStartedDummyHash(typed: string): void {
    this.signIn.ran();
    expect(this.verify).toHaveBeenCalledOnce();
    expect(receiveValueOf(this.verify.mock.calls[0][0])).toBe(typed);
    expect(receiveValueOf(this.verify.mock.calls[0][1])).toBe(DUMMY_HASH);
  }

  // The hasher checked the typed text once, against the stored hash of the
  // password of sign-up.
  thenThePasswordWasCheckedOnceAgainstTheStoredHashOf(typed: string, stored: string): void {
    this.signIn.ran();
    expect(this.verify).toHaveBeenCalledOnce();
    expect(checksOf(this.verify.mock.calls)).toEqual([[typed, `hashed:${stored}`]]);
  }

  thenThePasswordWasCheckedOnce(): void {
    this.signIn.ran();
    expect(this.verify).toHaveBeenCalledOnce();
  }

  thenNoPasswordWasChecked(): void {
    this.signIn.ran();
    expect(this.verify).not.toHaveBeenCalled();
  }

  thenNoPasswordWasHashedDuringTheSignIn(): void {
    this.signIn.ran();
    expect(this.hash).not.toHaveBeenCalled();
  }

  thenNoPasswordWasCheckedOrHashed(): void {
    this.signIn.ran();
    expect(this.verify).not.toHaveBeenCalled();
    expect(this.hash).not.toHaveBeenCalled();
  }

  thenTheUseCaseHashedOneDummyPassword(): void {
    const { hashed } = this.build.value();
    expect(hashed).toHaveLength(1);
    expect(receiveValueOf(hashed[0])).toBe('unknown-user-dummy-password');
  }

  thenNoRejectionWasUnhandled(): void {
    this.build.ran();
    expect(this.unhandled).toEqual([]);
  }

  // #91: the token issuer takes the stored user. The comparison reads the
  // received values: the issuer gets the id of the account that the store
  // holds, not a copy built from the request.
  thenTheTokenIssuerGotTheStoredUserOnce(): void {
    this.signIn.ran();
    expect(this.issue).toHaveBeenCalledOnce();
    expect(receiveUserOf(this.issue.mock.calls[0][0]).id).toBe(testUserId(1));
  }

  thenNoTokenWasIssued(): void {
    this.signIn.ran();
    expect(this.issue).not.toHaveBeenCalled();
  }

  // #105, #332: the repository gets the Username of the typed name of the
  // request, and the hasher gets the very password attempt of the request:
  // the typed text of the request reaches the hasher.
  thenThePortsGotTheUsernameAndTheAttemptOfTheRequest(): void {
    this.signIn.ran();
    expect(this.find).toHaveBeenCalledOnce();
    const [found] = this.find.mock.calls[0];
    expect(receiveValueOf(found)).toBe(this.typedName);
    expect(this.verify).toHaveBeenCalledOnce();
    expect(receiveValueOf(this.verify.mock.calls[0][0])).toBe('correct horse');
  }

  thenTheLogEntriesAre(entries: readonly UseCaseLogEntry[]): void {
    this.signIn.ran();
    expect(this.logger.entries).toEqual(entries);
  }

  thenNoLogEntryHolds(text: string): void {
    this.signIn.ran();
    expect(JSON.stringify(this.logger.entries)).not.toContain(text);
  }

  thenNoPortWasCalled(): void {
    this.signIn.ran();
    expect(this.find).not.toHaveBeenCalled();
    expect(this.verify).not.toHaveBeenCalled();
    expect(this.issue).not.toHaveBeenCalled();
  }

  // Runs the given steps and builds the use case once. The calls of the
  // ports start again after the build, so a then step sees only the calls
  // of the when steps. The constructor starts the dummy hash.
  private async built(): Promise<Built> {
    await this.arrangements.run();
    if (this.builtOnce === undefined) {
      this.clearCalls();
      const login = new LoginUseCase(this.users, this.hasher, this.tokens);
      const hashed = this.hash.mock.calls.map(([password]) => password);
      this.clearCalls();
      this.builtOnce = { login, hashed };
    }
    return this.builtOnce;
  }

  private async signInWith(login: Login, username: string, typed: string): Promise<this> {
    const request = loginRequest(username, typed);
    this.typedName = username;
    await this.signIn.record(() => login.execute(request));
    return this;
  }

  private clearCalls(): void {
    for (const spy of [this.hash, this.verify, this.find, this.issue]) {
      spy.mockClear();
    }
  }
}

// The checks that the PasswordHasher port saw: the typed text and the hash
// text of each call. A test double of a port is border code, so it receives
// the text. It receives the hash text too: a structural comparison ignores
// the ECMAScript private field of a PasswordHash (#138).
function checksOf(
  calls: readonly (readonly [PasswordAttempt, PasswordHash])[],
): (readonly [string, string])[] {
  return calls.map(([attempt, hash]) => [receiveValueOf(attempt), receiveValueOf(hash)] as const);
}
