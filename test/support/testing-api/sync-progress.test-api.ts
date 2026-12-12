import { ProgressRowMapper } from '../../../src/adapters/persistence/progress-row.mapper.js';
import type { LevelResultValues } from '../../../src/adapters/received.js';
import { LoggingAspect } from '../../../src/application/aspects/logging-aspect.js';
import type { Clock } from '../../../src/application/ports/clock.js';
import type { LevelFinder } from '../../../src/application/ports/level-repository.js';
import type { UseCaseLogEntry } from '../../../src/application/ports/logger.js';
import type { ProgressRepository } from '../../../src/application/ports/progress-repository.js';
import type { ProgressProblem } from '../../../src/application/progress/progress-problem.js';
import type { ProgressView } from '../../../src/application/progress/progress-view.js';
import {
  type SyncProgress,
  type SyncProgressRequest,
  SyncProgressUseCase,
} from '../../../src/application/progress/sync-progress.use-case.js';
import type { PlayerProgress } from '../../../src/domain/progress/player-progress.js';
import { Score } from '../../../src/domain/progress/score.js';
import { Stars } from '../../../src/domain/shared/stars.js';
import type { SyncInstant } from '../../../src/domain/progress/sync-instant.js';
import type { Result } from '../../../src/domain/shared/result.js';
import type { MockInstance } from 'vitest';
import { FakeStopwatch } from '../fake-stopwatch.js';
import { FixedClock } from '../fixed-clock.js';
import { type HeldGame, heldLevel, heldLevels } from '../held-levels.js';
import { InMemoryLevelRepository } from '../in-memory-level-repository.js';
import { InMemoryProgressRepository } from '../in-memory-progress-repository.js';
import { levelJson, levelValidators } from '../level-format.js';
import { ProgressMother } from '../object-mother/progress-mother.js';
import { UserMother } from '../object-mother/user-mother.js';
import type { ProgressRows } from '../progress-rows.js';
import { progressPartsOf } from '../recording-receiver.js';
import { valueOf } from '../result.js';
import { testUserId } from '../user-ids.js';
import { Arrangements } from './arrangements.js';
import { RecordingLogger } from './recording-logger.js';
import { WhenOutcome } from './when-outcome.js';

// One sync as a test names it: the gameId, the score and the level results,
// as plain values. A sync with no gameId syncs hexa-lines, and a sync with no
// score key sends a score of 120. A score key with undefined sends no score.
// A sync with no user is of user 1.
export interface SyncValues {
  readonly user?: number;
  readonly gameId?: string;
  readonly score?: number;
  readonly results?: readonly LevelResultValues[];
}

// A stored progress as a then step names it. A then step checks only the
// parts that it names.
export interface StoredProgress {
  readonly highScore?: number | null;
  readonly updatedAt?: SyncInstant;
  readonly results?: readonly LevelResultValues[];
}

// A failure of a sync as a test names it, with plain values.
export type SyncFailure =
  | { readonly kind: 'unknown-user' }
  | { readonly kind: 'unknown-level'; readonly result: LevelResultValues }
  | { readonly kind: 'too-many-stars'; readonly result: LevelResultValues; readonly most: number };

type SyncAnswer = Result<ProgressView, ProgressProblem>;

// Testing API of SyncProgressUseCase (API-FR-02, DS-6). It builds the use case
// and its test doubles, and the doubles stay private: a test names no
// double. The progress store, the clock and the LevelFinder role of the
// level store (#193) are the ports of the use case. A sync is of user 1
// unless it names another user.
// The given steps run their syncs before the next when step, in order. A
// then step reads the answers of the last when step and the rows that the
// store held after it. A then step fails when no when step ran.
export class SyncProgressTestApi {
  private progress = new InMemoryProgressRepository();
  private readonly fixedClock = new FixedClock(ProgressMother.START);
  private clock: Clock = this.fixedClock;
  // The levels that the tests sync: each one has 3 star thresholds (DS-6).
  private levels: LevelFinder = heldLevels([['hexa-fit', ['fit-01', 'fit-02']]]);
  private findFor: MockInstance<LevelFinder['findFor']> | undefined;
  private readonly logger = new RecordingLogger();
  private readonly arrangements = new Arrangements();
  private readonly outcome = new WhenOutcome<readonly SyncAnswer[]>();
  // The user and the gameId of each sync of the scenario, as JSON text.
  private readonly progressKeys = new Set<string>();
  private stored: readonly ProgressRows[] = [];

  givenASync(values: SyncValues = {}): this {
    this.arrangements.add(() => this.useCase().execute(this.requestOf(values)));
    return this;
  }

  // Stores the rows as they are, with no check, as a manual change of the
  // database can leave them. So a row can break a rule.
  givenTheStoredRows(rows: ProgressRows): this {
    this.arrangements.add(() => this.progress.storeRows(rows));
    return this;
  }

  givenFiveMinutesPass(): this {
    this.arrangements.add(() => this.fixedClock.advanceBy(ProgressMother.FIVE_MINUTES_MS));
    return this;
  }

  // The clock moves back five minutes, as a server clock can after a reset.
  givenTheClockGoesBackFiveMinutes(): this {
    this.arrangements.add(() => this.fixedClock.advanceBy(-ProgressMother.FIVE_MINUTES_MS));
    return this;
  }

  // #97: the types forbid a Clock that gives another value than a SyncInstant.
  givenTheClockGivesNoSyncInstant(): this {
    this.arrangements.add(() => {
      this.clock = { now: () => new Date(Number.NaN) as unknown as SyncInstant };
    });
    return this;
  }

  // The repository fails with unknown-user when no user has the id of the
  // key (#137).
  givenTheProgressStoreKnowsNoUser(): this {
    this.progress = new InMemoryProgressRepository([]);
    return this;
  }

  // The level store holds a level of each named gameId and levelId, with 3
  // star thresholds.
  givenTheLevelStoreHolds(games: readonly HeldGame[]): this {
    this.levels = heldLevels(games);
    return this;
  }

  // The level finder gives this level for every read, whatever gameId the
  // read names. So a test sees what the use case does with a level of
  // another game (DS-6).
  givenTheLevelFinderGivesOnlyTheLevel(gameId: string, levelId: string): this {
    const level = heldLevel(gameId, levelId);
    this.levels = { findFor: () => Promise.resolve([level]) };
    return this;
  }

  // The level store holds one Sort level: the example of the level format,
  // cut to its first star thresholds. The Sort LevelValidator restores it (DS-6).
  givenTheLevelStoreHoldsASortLevel(levelId: string, starThresholds: number): this {
    const json = levelJson('hexa-sort', levelId);
    const stars = (json.section.stars as unknown[]).slice(0, starThresholds);
    const levels = new InMemoryLevelRepository(levelValidators());
    levels.storeRow({ ...json, section: { ...json.section, stars } });
    this.levels = levels;
    return this;
  }

  // A stored row that breaks a rule has no star thresholds (#147).
  givenTheStoredRowOfTheLevelIsBroken(gameId: string, levelId: string): this {
    const levels = new InMemoryLevelRepository(levelValidators());
    levels.storeRow({
      gameId,
      levelId,
      order: 1,
      version: 1,
      topology: 'hex',
      section: { broken: true },
    });
    this.levels = levels;
    return this;
  }

  async whenSyncing(values: SyncValues = {}): Promise<this> {
    return this.when(() => this.useCase().execute(this.requestOf(values)), values);
  }

  // SyncProgress binds UseCase, so LoggingAspect wraps it under its own name
  // (decisions 7 and 10).
  async whenSyncingThroughTheLoggingAspect(values: SyncValues = {}): Promise<this> {
    const aspect = new LoggingAspect(
      this.useCase(),
      'SyncProgress',
      this.logger,
      new FakeStopwatch(),
    );
    return this.when(() => aspect.execute(this.requestOf(values)), values);
  }

  // The request types forbid this value. The mapper of the border builds
  // every value, so a value that is not a Score is a defect of the caller.
  async whenSyncingAScoreThatIsNotAScore(score: number): Promise<this> {
    return this.when(
      () =>
        this.useCase().execute({
          ...this.requestOf({}),
          score: score as unknown as Score,
        }),
      {},
    );
  }

  // Two syncs overlap: both start before either one ends.
  async whenTwoSyncsOverlap(first: SyncValues, second: SyncValues): Promise<this> {
    await this.arrangements.run();
    this.watchTheLevels();
    this.remember(first, second);
    await this.outcome.record(() =>
      Promise.all([first, second].map((values) => this.useCase().execute(this.requestOf(values)))),
    );
    this.stored = this.progress.all();
    return this;
  }

  // The stale sync starts first, but reaches the progress store only after
  // the fresh sync saved. The clock moves five minutes between the two.
  async whenAStaleSyncSavesLast(stale: SyncValues, fresh: SyncValues): Promise<this> {
    await this.arrangements.run();
    this.watchTheLevels();
    this.remember(stale, fresh);
    await this.outcome.record(async () => {
      let openGate = (): void => {};
      const gate = new Promise<void>((resolve) => {
        openGate = resolve;
      });
      const held = new SyncProgressUseCase(
        intercepted(this.progress, () => gate),
        this.levels,
        this.clock,
      );
      const staleSync = held.execute(this.requestOf(stale));
      this.fixedClock.advanceBy(ProgressMother.FIVE_MINUTES_MS);
      await this.useCase().execute(this.requestOf(fresh));
      openGate();
      return [await staleSync];
    });
    this.stored = this.progress.all();
    return this;
  }

  thenTheSyncSucceeds(): void {
    expect(this.answer().ok).toBe(true);
  }

  thenBothSyncsSucceed(): void {
    expect(this.outcome.value().map((answer) => answer.ok)).toEqual([true, true]);
  }

  // The answer of the last sync delivers the parts of the progress that the
  // store holds.
  thenTheSyncGivesTheStoredProgressOf(gameId: string): void {
    const answer = this.answer();
    expect(answer.ok ? progressPartsOf(answer.value) : answer).toEqual(
      progressPartsOf(this.storedProgressOf(gameId)),
    );
  }

  // The answer of the last sync delivers these level results, in this order.
  thenTheLastSyncGivesTheResults(results: readonly LevelResultValues[]): void {
    const answer = this.answer();
    expect(answer.ok ? progressPartsOf(answer.value).results : undefined).toEqual(
      results.map((values) => ProgressMother.levelResult(values)),
    );
  }

  thenTheSyncFailsWith(failure: SyncFailure): void {
    expect(this.answer()).toEqual({ ok: false, error: problemOf(failure) });
  }

  thenTheSyncFailsWithTheKind(kind: ProgressProblem['kind']): void {
    const answer = this.answer();
    expect(answer.ok || answer.error.kind).toBe(kind);
  }

  // The guard of the aggregate throws, so the client gets a 500 (decision 11).
  thenTheSyncRejectsWith(error: Error): void {
    const rejection = this.outcome.rejection();
    expect(() => {
      throw rejection;
    }).toThrow(error);
  }

  // A stored value that breaks its rule is a server fault, so the sync
  // rejects with an Error and gives no answer (decision 11).
  thenTheSyncRejectsWithTheFault(message: string): void {
    expect(this.outcome.rejection()).toEqual(new Error(message));
  }

  // The store holds these rows and no other, value by value. The step builds
  // no progress, so it also reads a row that breaks a rule.
  thenTheStoreStillHolds(rows: ProgressRows): void {
    this.outcome.ran();
    expect(this.stored).toEqual([rows]);
  }

  thenTheStoredProgressIs(gameId: string, expected: StoredProgress): void {
    this.thenTheStoredProgressOfUserIs(1, gameId, expected);
  }

  thenTheStoredProgressOfUserIs(user: number, gameId: string, expected: StoredProgress): void {
    this.outcome.ran();
    const stored = this.storedProgressOf(gameId, user);
    expect(stored).not.toBeNull();
    const parts = progressPartsOf(stored);
    if (expected.highScore === null) {
      expect(parts?.highScore).toBeNull();
    } else if (expected.highScore !== undefined) {
      expect(parts?.highScore?.equals(valueOf(Score.of(expected.highScore)))).toBe(true);
    }
    if (expected.updatedAt !== undefined) {
      expect(parts?.updatedAt).toEqual(expected.updatedAt);
    }
    if (expected.results !== undefined) {
      expect(parts?.results).toEqual(
        expected.results.map((values) => ProgressMother.levelResult(values)),
      );
    }
  }

  // Every part of the stored progress, the key of user 1 included. A
  // progress with no highScore has none.
  thenTheStoredProgressIsExactly(
    gameId: string,
    expected: {
      readonly highScore?: number;
      readonly updatedAt: SyncInstant;
      readonly results: readonly LevelResultValues[];
    },
  ): void {
    this.outcome.ran();
    const { highScore } = expected;
    expect(progressPartsOf(this.storedProgressOf(gameId))).toEqual({
      key: ProgressMother.key(1, gameId),
      highScore: highScore === undefined ? null : valueOf(Score.of(highScore)),
      updatedAt: expected.updatedAt,
      results: expected.results.map((values) => ProgressMother.levelResult(values)),
    });
  }

  thenNoProgressIsStoredFor(gameId: string): void {
    this.outcome.ran();
    expect(this.storedProgressOf(gameId)).toBeNull();
  }

  // A sync with no result reads no level (#171).
  thenNoLevelWasRead(): void {
    this.outcome.ran();
    expect(this.findFor).not.toHaveBeenCalled();
  }

  // One read per sync (#217): findFor() once, with the gameId and every
  // result in the order of the request.
  thenTheLevelsWereReadOnceFor(gameId: string, results: readonly LevelResultValues[]): void {
    this.outcome.ran();
    expect(this.findFor).toHaveBeenCalledTimes(1);
    expect(this.findFor).toHaveBeenCalledWith(
      ProgressMother.gameId(gameId),
      results.map((values) => ProgressMother.levelResult(values)),
    );
  }

  thenTheLogEntriesAre(entries: readonly UseCaseLogEntry[]): void {
    this.outcome.ran();
    expect(this.logger.entries).toEqual(entries);
  }

  private async when(sync: () => Promise<SyncAnswer>, values: SyncValues): Promise<this> {
    await this.arrangements.run();
    this.watchTheLevels();
    this.remember(values);
    await this.outcome.record(async () => [await sync()]);
    this.stored = this.progress.all();
    return this;
  }

  // The use case holds no state, so each sync gets a new one with the
  // doubles of the scenario.
  private useCase(): SyncProgress {
    return new SyncProgressUseCase(this.progress, this.levels, this.clock);
  }

  // Builds the request as the mapper of the border does: the use case gets
  // domain values.
  private requestOf(values: SyncValues): SyncProgressRequest {
    const { user = 1, gameId = 'hexa-lines', results = [] } = values;
    const score = 'score' in values ? values.score : 120;
    this.progressKeys.add(keyTextOf(user, gameId));
    return {
      userId: UserMother.id(user),
      gameId: ProgressMother.gameId(gameId),
      score: score === undefined ? undefined : valueOf(Score.of(score)),
      results: results.map((values) => ProgressMother.levelResult(values)),
    };
  }

  private remember(...syncs: readonly SyncValues[]): void {
    for (const { user = 1, gameId = 'hexa-lines' } of syncs) {
      this.progressKeys.add(keyTextOf(user, gameId));
    }
  }

  private watchTheLevels(): void {
    this.findFor ??= vi.spyOn(this.levels, 'findFor');
  }

  // The progress that the store held after the when step, or null.
  private storedProgressOf(gameId: string, user = 1): PlayerProgress | null {
    if (!this.progressKeys.has(keyTextOf(user, gameId))) {
      throw new Error(`No sync of the scenario names user ${user} and the game ${gameId}.`);
    }
    const rows = this.stored.find(
      ({ progress }) => progress.userId === testUserId(user) && progress.gameId === gameId,
    );
    return rows === undefined
      ? null
      : ProgressRowMapper.toAggregate(rows.progress, rows.levelResults);
  }

  private answer(): SyncAnswer {
    const answers = this.outcome.value();
    const last = answers.at(-1);
    if (last === undefined) {
      throw new Error('The when step gave no answer.');
    }
    return last;
  }
}

// The text of a user and a gameId. JSON keeps the two values apart.
function keyTextOf(user: number, gameId: string): string {
  return JSON.stringify([user, gameId]);
}

function problemOf(failure: SyncFailure): ProgressProblem {
  switch (failure.kind) {
    case 'unknown-user':
      return failure;
    case 'unknown-level':
      return { kind: 'unknown-level', result: ProgressMother.levelResult(failure.result) };
    case 'too-many-stars':
      return {
        kind: 'too-many-stars',
        result: ProgressMother.levelResult(failure.result),
        most: valueOf(Stars.of(failure.most)),
      };
  }
}

// Wraps a repository. Each call of a method first awaits `before`, which
// gets the method name. The stale sync uses it to hold its calls.
function intercepted(
  repository: ProgressRepository,
  before: (method: string) => Promise<void>,
): ProgressRepository {
  return new Proxy(repository, {
    get(target, property, receiver) {
      const member: unknown = Reflect.get(target, property, receiver);
      if (typeof member !== 'function') {
        return member;
      }
      return async (...args: unknown[]) => {
        await before(String(property));
        return Reflect.apply(member, target, args) as unknown;
      };
    },
  });
}
