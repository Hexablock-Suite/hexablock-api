import { AuthorizationAspect } from '../../../src/application/aspects/authorization-aspect.js';
import { LoggingAspect } from '../../../src/application/aspects/logging-aspect.js';
import type {
  ProtectedGetProgress,
  ProtectedSyncProgress,
} from '../../../src/application/aspects/protected-ports.js';
import {
  type InvalidInput,
  type RequestBuilder,
  requestAsRead,
  requestOfSessionUser,
  SessionAspect,
  type SessionRequest,
  type SessionUseCase,
} from '../../../src/application/aspects/session-aspect.js';
import {
  type AuthenticateToken,
  AuthenticateTokenUseCase,
} from '../../../src/application/auth/authenticate-token.use-case.js';
import { GetCurrentUserUseCase } from '../../../src/application/auth/get-current-user.use-case.js';
import { GetGlobalLeaderboardUseCase } from '../../../src/application/leaderboard/get-global-leaderboard.use-case.js';
import { GetLevelLeaderboardUseCase } from '../../../src/application/leaderboard/get-level-leaderboard.use-case.js';
import { UpdateLevelsUseCase } from '../../../src/application/levels/update-levels.use-case.js';
import type { GlobalBoardReader } from '../../../src/application/ports/global-board-reader.js';
import type { LevelBoardReader } from '../../../src/application/ports/level-board-reader.js';
import type { UseCaseLogEntry } from '../../../src/application/ports/logger.js';
import { GetProgressUseCase } from '../../../src/application/progress/get-progress.use-case.js';
import type { ProgressView } from '../../../src/application/progress/progress-view.js';
import { SyncProgressUseCase } from '../../../src/application/progress/sync-progress.use-case.js';
import type { UseCase } from '../../../src/application/use-case.js';
import type { PlayerProgress } from '../../../src/domain/progress/player-progress.js';
import { Score } from '../../../src/domain/progress/score.js';
import { LevelId } from '../../../src/domain/shared/level-id.js';
import { err, ok, type Result } from '../../../src/domain/shared/result.js';
import type { LevelEditors } from '../../../src/domain/user/level-editors.js';
import { InMemoryUserRepository, PrefixTokenIssuer } from '../auth/fakes.js';
import { FakeStopwatch } from '../fake-stopwatch.js';
import { FixedClock } from '../fixed-clock.js';
import { InMemoryLevelRepository } from '../in-memory-level-repository.js';
import { InMemoryProgressRepository } from '../in-memory-progress-repository.js';
import { levelJson, levelValidators } from '../level-format.js';
import { storeLevel } from '../level-store.js';
import { incomingLevel } from '../level-update.js';
import { ProgressMother } from '../object-mother/progress-mother.js';
import { UserMother } from '../object-mother/user-mother.js';
import { progressPartsOf } from '../recording-receiver.js';
import { valueOf } from '../result.js';
import { Arrangements } from './arrangements.js';
import { RecordingLogger } from './recording-logger.js';
import { WhenOutcome } from './when-outcome.js';

// A protected operation, by the name of its input port.
export type ProtectedOperation =
  | 'SyncProgress'
  | 'GetProgress'
  | 'GetGlobalLeaderboard'
  | 'GetLevelLeaderboard'
  | 'UpdateLevels'
  | 'GetCurrentUser';

// The session token of a call as a test names it: no token, a token that
// no issuer signed, or the token of the account of user n.
export type CallToken = 'no-token' | 'not-valid-token' | { readonly user: number };

// The input of a call as a test names it: an input that the border read, or
// one that it refused.
export type CallInput = 'good-input' | 'refused-input';

// The client value that the refused input quotes.
export const REFUSED_VALUE = 'Hexa Lines';

const REFUSED: InvalidInput = {
  kind: 'invalid-input',
  problems: [`gameId must be a lowercase slug of 1 to 64 characters, got "${REFUSED_VALUE}".`],
};

type Answer = Result<unknown, { readonly kind: string }>;

// A pass-through around a use case that keeps the Result the wrapped use
// case produced, when the Result is ok, so a then step can compare the
// value that the border delivered with the one the use case gave.
class RecordingInner<TRequest, TValue, TError> implements UseCase<
  TRequest,
  Result<TValue, TError>
> {
  constructor(
    private readonly inner: UseCase<TRequest, Result<TValue, TError>>,
    private readonly capture: (result: Result<TValue, TError>) => void,
  ) {}

  async execute(request: TRequest): Promise<Result<TValue, TError>> {
    const result = await this.inner.execute(request);
    if (result.ok) {
      this.capture(result);
    }
    return result;
  }
}

// Testing API of SessionAspect (SES-06, PRG-04) around each protected use
// case, with the production functions that build the request, as AppModule
// wires it. AuthenticateToken and the wrapped use case are the real ones.
// The test doubles replace their ports only, and they stay private: a test
// names no double. The level store holds fit-01 of hexa-fit. No account is
// stored and no account edits the levels unless a given step says so. A then
// step reads the outcome of the last when step. A then step fails when no
// when step ran.
export class SessionAspectTestApi {
  private readonly users = new InMemoryUserRepository();
  private readonly tokens = new PrefixTokenIssuer();
  private readonly progress = new InMemoryProgressRepository();
  private readonly levels = new InMemoryLevelRepository(levelValidators());
  private readonly boards = {
    highScores: vi.fn<GlobalBoardReader['highScores']>(() => Promise.resolve([])),
    standings: vi.fn<GlobalBoardReader['standings']>(() => Promise.resolve([])),
    levelResults: vi.fn<LevelBoardReader['levelResults']>(() => Promise.resolve([])),
  } satisfies GlobalBoardReader & LevelBoardReader;
  private editors: LevelEditors = UserMother.levelEditors([]);
  private readonly logger = new RecordingLogger();
  private readonly arrangements = new Arrangements();
  private readonly outcome = new WhenOutcome<Answer>();
  private portCalls: () => number = () => 0;
  // The ok Result that the recording pass-through kept from the last call.
  private captured: unknown;
  private stored = new Map<number, PlayerProgress | null>();
  private readonly storedUsers: number[] = [];

  constructor() {
    this.arrangements.add(() => storeLevel(this.levels, levelJson('hexa-fit', 'fit-01')));
  }

  givenTheStoredAccounts(...users: readonly number[]): this {
    for (const user of users) {
      this.storedUsers.push(user);
      this.arrangements.add(async () => {
        valueOf(await this.users.add(UserMother.account(user)));
      });
    }
    return this;
  }

  givenAStoredScore(user: number, gameId: string, score: number): this {
    this.arrangements.add(() => {
      const progress = ProgressMother.startedBy(user, gameId);
      progress.recordScore(valueOf(Score.of(score)), ProgressMother.START);
      return this.progress.save(progress);
    });
    return this;
  }

  givenTheLevelEditors(users: readonly number[]): this {
    this.editors = UserMother.levelEditors(users);
    return this;
  }

  // A call of the operation through SessionAspect.
  async whenCalling(
    operation: ProtectedOperation,
    token: CallToken,
    input: CallInput = 'good-input',
  ): Promise<this> {
    return this.when(() => this.call(operation, token, input, 'alone'));
  }

  // The same call inside LoggingAspect, and AuthenticateToken inside its
  // own, as AppModule wires them.
  async whenCallingThroughTheLoggingAspect(
    operation: ProtectedOperation,
    token: CallToken,
    input: CallInput = 'good-input',
  ): Promise<this> {
    return this.when(() => this.call(operation, token, input, 'logged'));
  }

  // User n syncs a score of hexa-lines. With another user, the input object
  // also carries the userId of that user, as a body can.
  async whenUserSyncsAScore(
    user: number,
    score: number,
    options: { readonly inputNamesUser?: number } = {},
  ): Promise<this> {
    const { inputNamesUser } = options;
    const input = {
      gameId: ProgressMother.gameId('hexa-lines'),
      score: valueOf(Score.of(score)),
      results: [],
      ...(inputNamesUser === undefined ? {} : { userId: UserMother.id(inputNamesUser) }),
    };
    const syncProgress: ProtectedSyncProgress = this.wrapped(
      this.syncProgress(),
      requestOfSessionUser,
    );
    return this.when(() =>
      syncProgress.execute({ token: this.tokenOf({ user }), input: ok(input) }),
    );
  }

  async whenUserGetsTheProgressOf(user: number, gameId: string): Promise<this> {
    const getProgress: ProtectedGetProgress = this.wrapped(
      new GetProgressUseCase(this.progress),
      requestOfSessionUser,
    );
    const input = ok({ gameId: ProgressMother.gameId(gameId) });
    return this.when(() => getProgress.execute({ token: this.tokenOf({ user }), input }));
  }

  thenTheCallSucceeds(): void {
    expect(this.outcome.value()).toEqual(this.captured);
  }

  thenTheCallFailsWithMissingToken(): void {
    expect(this.outcome.value()).toEqual({ ok: false, error: { kind: 'missing-token' } });
  }

  thenTheCallFailsWithInvalidToken(): void {
    expect(this.outcome.value()).toEqual({ ok: false, error: { kind: 'invalid-token' } });
  }

  // The failure of the input comes out as it went in.
  thenTheCallFailsWithTheInputFailure(): void {
    expect(this.outcome.value()).toEqual({ ok: false, error: REFUSED });
  }

  // No port of the wrapped use case got a call, and the wrapped use case
  // gave no ok Result. GetCurrentUser has no port, so the second check
  // covers it.
  thenTheUseCaseDidNotRun(): void {
    this.outcome.ran();
    expect(this.portCalls()).toBe(0);
    expect(this.captured).toBeUndefined();
  }

  // The progress of user n in hexa-lines holds this high score.
  thenTheStoredHighScoreOfUserIs(user: number, score: number): void {
    this.outcome.ran();
    expect(progressPartsOf(this.storedOf(user))?.highScore).toEqual(valueOf(Score.of(score)));
  }

  thenNoProgressIsStoredForUser(user: number): void {
    this.outcome.ran();
    expect(this.storedOf(user)).toBeNull();
  }

  // The answer delivers the progress of user n: its key names the game, and
  // its high score tells the user, because the stored values of the two users
  // differ (PRG-04).
  thenTheAnswerIsTheProgressOfUser(user: number, gameId: string, score: number): void {
    const answer = this.outcome.value();
    const parts = answer.ok ? progressPartsOf(answer.value as ProgressView) : undefined;
    expect(parts === undefined ? answer : parts.key).toEqual(ProgressMother.key(user, gameId));
    expect(parts?.highScore).toEqual(valueOf(Score.of(score)));
  }

  // The answer is the UserId of the account of user n.
  thenTheAnswerIsTheUserIdOf(user: number): void {
    expect(this.outcome.value()).toEqual(ok(UserMother.id(user)));
  }

  thenTheLogEntriesAre(entries: readonly UseCaseLogEntry[]): void {
    this.outcome.ran();
    expect(this.logger.entries).toEqual(entries);
  }

  thenNoLogEntryHolds(text: string): void {
    this.outcome.ran();
    expect(JSON.stringify(this.logger.entries)).not.toContain(text);
  }

  // Runs the given steps, then the call. The count of the port calls starts
  // after the given steps. It keeps the progress that the store holds for
  // each stored account after the call.
  private async when(call: () => Promise<Answer>): Promise<this> {
    // A stale capture of an earlier when step never satisfies a later then.
    this.captured = undefined;
    await this.arrangements.run();
    const ports = [
      vi.spyOn(this.progress, 'find'),
      vi.spyOn(this.progress, 'update'),
      vi.spyOn(this.levels, 'findFor'),
      vi.spyOn(this.levels, 'holds'),
      vi.spyOn(this.levels, 'update'),
      this.boards.highScores,
      this.boards.standings,
      this.boards.levelResults,
    ];
    ports.forEach((port) => port.mockClear());
    await this.outcome.record(call);
    const calls = ports.reduce((sum, port) => sum + port.mock.calls.length, 0);
    this.portCalls = () => calls;
    this.stored = new Map(
      await Promise.all(
        this.storedUsers.map(
          async (user) =>
            [user, await this.progress.find(ProgressMother.key(user, 'hexa-lines'))] as const,
        ),
      ),
    );
    return this;
  }

  // The good input of each operation as the mapper of the border reads it.
  // Each one reaches a port of its use case. GetCurrentUser has no port and
  // no input of its own.
  private call(
    operation: ProtectedOperation,
    token: CallToken,
    input: CallInput,
    wiring: 'alone' | 'logged',
  ): Promise<Answer> {
    const gameId = ProgressMother.gameId('hexa-fit');
    const levelId = valueOf(LevelId.of('fit-01'));
    const run = <TInput extends object, TRequest, TValue, TError extends { readonly kind: string }>(
      useCase: UseCase<TRequest, Result<TValue, TError>>,
      requestOf: RequestBuilder<TInput, TRequest>,
      good: TInput,
    ): Promise<Answer> => {
      const request: SessionRequest<TInput> = {
        token: this.tokenOf(token),
        input: input === 'good-input' ? ok(good) : err(REFUSED),
      };
      if (wiring === 'alone') {
        return this.wrapped(useCase, requestOf).execute(request);
      }
      const session = this.wrapped(
        useCase,
        requestOf,
        this.logged(this.authenticate(), 'AuthenticateToken'),
      );
      return this.logged(session, operation).execute(request);
    };
    switch (operation) {
      case 'SyncProgress':
        return run(this.syncProgress(), requestOfSessionUser, {
          gameId,
          results: [
            ProgressMother.levelResult({ levelId: 'fit-01', stars: 1, moves: 9, elapsedMs: 30000 }),
          ],
        });
      case 'GetProgress':
        return run(new GetProgressUseCase(this.progress), requestOfSessionUser, { gameId });
      case 'GetGlobalLeaderboard':
        return run(new GetGlobalLeaderboardUseCase(this.boards), requestAsRead, gameId);
      case 'GetLevelLeaderboard':
        return run(new GetLevelLeaderboardUseCase(this.boards, this.levels), requestAsRead, {
          gameId,
          levelId,
        });
      case 'UpdateLevels':
        // The chain of AppModule: the list of level editors is inside.
        return run(
          new AuthorizationAspect(
            new UpdateLevelsUseCase(this.levels, levelValidators()),
            this.editors,
          ),
          requestOfSessionUser,
          { levels: [incomingLevel(levelJson('hexa-fit', 'fit-02'))] },
        );
      case 'GetCurrentUser':
        return run(new GetCurrentUserUseCase(), requestOfSessionUser, {});
    }
  }

  private wrapped<TInput, TRequest, TValue, TError>(
    useCase: UseCase<TRequest, Result<TValue, TError>>,
    requestOf: RequestBuilder<TInput, TRequest>,
    authenticate: AuthenticateToken = this.authenticate(),
  ): SessionUseCase<TInput, TValue, TError> {
    return new SessionAspect(
      new RecordingInner(useCase, (result) => {
        this.captured = result;
      }),
      authenticate,
      requestOf,
    );
  }

  private logged<TRequest, TValue, TError extends { readonly kind: string }>(
    useCase: UseCase<TRequest, Result<TValue, TError>>,
    name: string,
  ): UseCase<TRequest, Result<TValue, TError>> {
    return new LoggingAspect(useCase, name, this.logger, new FakeStopwatch());
  }

  private authenticate(): AuthenticateToken {
    return new AuthenticateTokenUseCase(this.tokens, this.users);
  }

  private syncProgress(): SyncProgressUseCase {
    return new SyncProgressUseCase(
      this.progress,
      this.levels,
      new FixedClock(ProgressMother.START),
    );
  }

  private tokenOf(token: CallToken): string | undefined {
    if (token === 'no-token') {
      return undefined;
    }
    return token === 'not-valid-token'
      ? 'a-forged-token'
      : this.tokens.issue(UserMother.account(token.user));
  }

  private storedOf(user: number): PlayerProgress | null {
    const stored = this.stored.get(user);
    if (stored === undefined) {
      throw new Error(`No given step stored the account of user ${user}.`);
    }
    return stored;
  }
}
