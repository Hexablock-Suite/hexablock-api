import { Test, type TestingModule } from '@nestjs/testing';
import type { MockInstance } from 'vitest';
import { LoggingAspect } from '../../../src/application/aspects/logging-aspect.js';
import type { ProtectedUpdateLevels } from '../../../src/application/aspects/protected-ports.js';
import { UPDATE_LEVELS } from '../../../src/application/levels/update-levels.use-case.js';
import { LEVEL_REPOSITORY } from '../../../src/application/ports/level-repository.js';
import { STOPWATCH } from '../../../src/application/ports/stopwatch.js';
import { TOKEN_ISSUER } from '../../../src/application/ports/token-issuer.js';
import { USER_REPOSITORY } from '../../../src/application/ports/user-repository.js';
import { ok } from '../../../src/domain/shared/result.js';
import { UserId } from '../../../src/domain/shared/user-id.js';
import { AppModule } from '../../../src/infrastructure/app.module.js';
import { InMemoryUserRepository, PrefixTokenIssuer } from '../auth/fakes.js';
import { FakeStopwatch } from '../fake-stopwatch.js';
import { stubTestEnvironment } from '../http/test-app.js';
import { InMemoryLevelRepository } from '../in-memory-level-repository.js';
import { levelJson, levelValidators } from '../level-format.js';
import { listedJson } from '../level-store.js';
import { incomingLevel } from '../level-update.js';
import { spyOnNestLogger } from '../nest-logger-spy.js';
import { UserMother } from '../object-mother/user-mother.js';
import { valueOf } from '../result.js';
import { testUserId } from '../user-ids.js';
import { Arrangements } from './arrangements.js';
import { WhenOutcome } from './when-outcome.js';

// The editor is user 1, and the account outside the list is user 2.
const EDITOR = 1;
const OUTSIDER = 2;

// What a call of the level update port gave and what the store held after it.
interface UpdateOutcome {
  readonly answer: Awaited<ReturnType<ProtectedUpdateLevels['execute']>>;
  readonly stored: unknown;
}

// Testing API of the composition root, AppModule (#180, #331). It builds the
// module with the doubles of the stores, the token issuer and the stopwatch,
// and the doubles stay private: a test names no double. The given steps
// prepare the accounts and the list of level editors. The when step builds
// the module, then calls the level update port with the token of an
// account. The logger spy starts after the build, so a then step sees only
// the lines of the when step. A hook of the test closes the module and
// restores the environment and the spies. A then step fails when no when
// step ran.
export class AppModuleTestApi {
  private readonly users = new InMemoryUserRepository();
  private readonly tokens = new PrefixTokenIssuer();
  private readonly levels = new InMemoryLevelRepository(levelValidators());
  private readonly arrangements = new Arrangements();
  private readonly tokenOf = new Map<number, string>();
  private readonly outcome = new WhenOutcome<UpdateOutcome>();
  private editorIds = '';
  private moduleRef: TestingModule | undefined;
  private updateLevels: ProtectedUpdateLevels | undefined;
  private lines: { readonly log: MockInstance; readonly warn: MockInstance } | undefined;

  // The account of user 1 is stored and its id is in LEVEL_EDITOR_IDS.
  givenAnEditorAccount(): this {
    this.editorIds = testUserId(EDITOR);
    return this.givenTheAccountOf(EDITOR);
  }

  // The account of user 2 is stored, and its id is not in LEVEL_EDITOR_IDS.
  givenAnAccountOutsideTheEditorList(): this {
    return this.givenTheAccountOf(OUTSIDER);
  }

  // The account outside the list calls the port with its token.
  async whenTheAccountOutsideTheListUpdatesALevel(): Promise<this> {
    const token = this.tokenFor(OUTSIDER);
    const port = await this.built();
    await this.outcome.record(() => this.updateWith(port, token));
    return this;
  }

  // The editor calls the port with its token.
  async whenTheEditorUpdatesALevel(): Promise<this> {
    const token = this.tokenFor(EDITOR);
    const port = await this.built();
    await this.outcome.record(() => this.updateWith(port, token));
    return this;
  }

  // Closes the module, then restores the environment and the spies.
  async closeTheModule(): Promise<void> {
    await this.moduleRef?.close();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  }

  // UPDATE_LEVELS is LoggingAspect over SessionAspect over
  // AuthorizationAspect over UpdateLevelsUseCase.
  thenThePortIsTheLoggingAspect(): void {
    this.outcome.ran();
    expect(this.updateLevels).toBeInstanceOf(LoggingAspect);
  }

  thenTheAccountOutsideTheListWasRejected(): void {
    expect(this.outcome.value().answer).toEqual({
      ok: false,
      error: { kind: 'not-a-level-editor', userId: valueOf(UserId.from(testUserId(OUTSIDER))) },
    });
  }

  // The authorization stops the call before the use case saves.
  thenNoLevelWasStoredAfterTheRejection(): void {
    expect(this.outcome.value().stored).toEqual([]);
  }

  // The outer layer writes the line of the rejected attempt, once.
  thenTheRejectionWasWarnedOnce(): void {
    this.outcome.ran();
    expect(this.lines?.warn).toHaveBeenCalledExactlyOnceWith(
      `useCase=UpdateLevels outcome=failure kind=not-a-level-editor userId=${testUserId(OUTSIDER)} elapsedMs=75`,
    );
  }

  // An accepted call writes no warning line.
  thenNoLineWasWarned(): void {
    this.outcome.ran();
    expect(this.lines?.warn).not.toHaveBeenCalled();
  }

  thenTheEditorWasAccepted(): void {
    expect(this.outcome.value().answer).toEqual({ ok: true, value: undefined });
  }

  // The port checks the session through the AuthenticateToken chain, so the
  // call adds one line of that name. The stopwatch of the module is fake, so
  // each duration is known. A rejected call writes its own line as a warning.
  thenOnlyTheSessionCheckWasLogged(): void {
    this.outcome.ran();
    expect(this.lines?.log.mock.calls).toEqual([
      ['useCase=AuthenticateToken outcome=success elapsedMs=25'],
    ]);
  }

  thenTheSessionCheckAndTheUpdateWereLogged(): void {
    this.outcome.ran();
    expect(this.lines?.log.mock.calls).toEqual([
      ['useCase=AuthenticateToken outcome=success elapsedMs=25'],
      ['useCase=UpdateLevels outcome=success elapsedMs=75'],
    ]);
  }

  thenTheLevelOfTheEditorIsStored(): void {
    expect(this.outcome.value().stored).toEqual([levelJson('hexa-fit')]);
  }

  private givenTheAccountOf(n: number): this {
    const account = UserMother.account(n);
    this.tokenOf.set(n, this.tokens.issue(account));
    this.arrangements.add(async () => valueOf(await this.users.add(account)));
    return this;
  }

  // The token of the account that a given step stored. A when step without
  // its given step fails here, before the module is built.
  private tokenFor(n: number): string {
    const token = this.tokenOf.get(n);
    if (token === undefined) {
      throw new Error(`Give the account of user ${n} before the when step.`);
    }
    return token;
  }

  private async updateWith(port: ProtectedUpdateLevels, token: string): Promise<UpdateOutcome> {
    const answer = await port.execute({
      token,
      input: ok({ levels: [incomingLevel(levelJson('hexa-fit'))] }),
    });
    return { answer, stored: await listedJson(this.levels) };
  }

  // Builds the module once. The stubs of the environment come first, as
  // AppModule reads them when it compiles.
  private async built(): Promise<ProtectedUpdateLevels> {
    if (this.updateLevels === undefined) {
      stubTestEnvironment();
      vi.stubEnv('LEVEL_EDITOR_IDS', this.editorIds);
      await this.arrangements.run();
      this.moduleRef = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(USER_REPOSITORY)
        .useValue(this.users)
        .overrideProvider(TOKEN_ISSUER)
        .useValue(this.tokens)
        .overrideProvider(LEVEL_REPOSITORY)
        .useValue(this.levels)
        .overrideProvider(STOPWATCH)
        .useValue(new FakeStopwatch(25))
        .compile();
      this.updateLevels = this.moduleRef.get<ProtectedUpdateLevels>(UPDATE_LEVELS);
      const { log, warn } = spyOnNestLogger();
      this.lines = { log, warn };
    }
    return this.updateLevels;
  }
}
