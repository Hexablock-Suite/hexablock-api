import type { UserRow } from '../../../src/adapters/persistence/user-row.mapper.js';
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

// The start of every hash that PrefixPasswordHasher makes.
const MADE_BY_THE_HASHER = /^hashed:/;

// The users row of user 1 with a username that breaks its rule. The name holds
// a space, which the rule of Username refuses. The key is the key of the name
// ada, so the lookup of ada finds the row. Each call gives a new row, so a
// change of the stored row does not reach the expected one.
function rowWithAnInvalidUsername(): UserRow {
  return {
    id: testUserId(1),
    username: 'ada lovelace',
    usernameKey: 'ada',
    passwordHash: 'hashed:correct horse',
  };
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
  private readonly build = new WhenOutcome<Login>();
  private readonly signIn = new WhenOutcome<Result<SessionToken, LoginProblem>>();
  private unhandled: unknown[] = [];
  private unhandledListener: ((reason: unknown) => void) | undefined;
  private typedName: string | undefined;
  private builtOnce: Login | undefined;

  // The account signs up through RegisterUseCase, as a player does.
  givenARegisteredUser(username: string, password: string): this {
    this.arrangements.add(() =>
      new RegisterUseCase(this.users, this.prefixHasher, this.ids).execute(
        registerRequest(username, password),
      ),
    );
    return this;
  }

  // Stores the row of ada as it is, with no check, so the store holds an
  // account that no sign-up stores.
  givenAStoredAccountWhoseUsernameBreaksItsRule(): this {
    this.arrangements.add(() => this.users.storeRow(rowWithAnInvalidUsername()));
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

  // Builds the use case. The record of the unhandled rejections is armed by
  // the build, so every when step that builds covers it, and it stays armed
  // until thenNoRejectionWasUnhandled() reads it. The single flush tick after
  // the build is setup only: it gives a rejection that Node reports right at
  // the build a turn to land in the record. No assertion depends on it.
  async whenTheUseCaseIsBuilt(): Promise<this> {
    await this.build.record(async () => {
      const built = await this.built();
      await new Promise((resolve) => setTimeout(resolve, 0));
      return built;
    });
    return this;
  }

  // Signs in with the username and the typed text, as AuthDtoMapper builds
  // them. The use case is built once, before the first sign-in.
  async whenSigningIn(username: string, typed: string): Promise<this> {
    const login = await this.built();
    return this.signInWith(login, username, typed);
  }

  // Login binds UseCase, so LoggingAspect wraps it under its own name
  // (decisions 7 and 10).
  async whenSigningInThroughTheLoggingAspect(username: string, typed: string): Promise<this> {
    const login = await this.built();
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

  // The sign-in rejects with the error of the row, a server fault, and gives no
  // answer of the client, such as invalid-credentials (decision 11).
  thenTheSignInRejectsWithTheInvalidStoredUsername(): void {
    expect(this.signIn.rejection()).toEqual(
      new Error(`The users row ${testUserId(1)} holds an invalid username.`),
    );
  }

  // The rejected sign-in left the one row of the store as the given step
  // stored it.
  thenTheRowWithTheInvalidUsernameIsUnchanged(): void {
    this.signIn.rejection();
    expect(this.users.all()).toEqual([rowWithAnInvalidUsername()]);
  }

  // ACC-12: the hash work of the sign-in was one check of the typed text, the
  // work of a wrong password. The check ran against a hash that the hasher
  // made, so it costs the full work. The sign-in made no hash of its own.
  thenTheSignInCostOneHashCheckOf(typed: string): void {
    this.signIn.ran();
    expect(this.hash).not.toHaveBeenCalled();
    expect(checksOf(this.verify.mock.calls)).toEqual([
      [typed, expect.stringMatching(MADE_BY_THE_HASHER)],
    ]);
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

  thenNoPasswordWasCheckedOrHashed(): void {
    this.signIn.ran();
    expect(this.verify).not.toHaveBeenCalled();
    expect(this.hash).not.toHaveBeenCalled();
  }

  // No rejection was unhandled from the build to this then step. It removes
  // the listener before any throwing statement, so the removal happens even
  // when the check of the when step or the assertion fails. The record is
  // cumulative: it holds every rejection of the whole span.
  thenNoRejectionWasUnhandled(): void {
    this.disarmUnhandledRejectionListener();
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
  // of the when steps. The constructor starts the dummy hash, so the record
  // of the unhandled rejections arms itself first.
  private async built(): Promise<Login> {
    this.armUnhandledRejectionListener();
    await this.arrangements.run();
    if (this.builtOnce === undefined) {
      this.clearCalls();
      this.builtOnce = new LoginUseCase(this.users, this.hasher, this.tokens);
      this.clearCalls();
    }
    return this.builtOnce;
  }

  // Arms the record of the unhandled rejections once, at the first build.
  // It is idempotent: one listener per instance, never a second one on a
  // later build. No test leaves the listener behind:
  // - the then step that reads the record removes it first;
  // - when the then step fails, it already removed it, because it removes
  //   it before any throwing statement;
  // - when the test ends before the then step (a test that only signs in),
  //   the hook of the test end removes it, passed or failed. In the tests
  //   that never read the record, the listener is inert: it records into an
  //   array that nothing reads, and the handler of vitest still fails a
  //   genuine unhandled rejection;
  // - a test that never builds never arms it.
  // A test that vitest cancels with a dynamic ctx.skip() runs no end hook;
  // no test of the suites that use this Testing API does that.
  private armUnhandledRejectionListener(): void {
    if (this.unhandledListener !== undefined) {
      return;
    }
    const record = (reason: unknown) => this.unhandled.push(reason);
    process.on('unhandledRejection', record);
    this.unhandledListener = record;
    onTestFinished(() => this.disarmUnhandledRejectionListener());
  }

  // Removes the listener. It is safe to call it twice: the hook of the test
  // end and the then step can both run it.
  private disarmUnhandledRejectionListener(): void {
    if (this.unhandledListener === undefined) {
      return;
    }
    process.off('unhandledRejection', this.unhandledListener);
    this.unhandledListener = undefined;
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
