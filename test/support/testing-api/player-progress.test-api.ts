import { receiveProgressOf } from '../../../src/adapters/received.js';
import type { LevelResult } from '../../../src/domain/progress/level-result.js';
import { PlayerProgress } from '../../../src/domain/progress/player-progress.js';
import type { ProgressKey } from '../../../src/domain/progress/progress-key.js';
import { Score } from '../../../src/domain/progress/score.js';
import type { SyncInstant } from '../../../src/domain/progress/sync-instant.js';
import { ProgressMother } from '../object-mother/progress-mother.js';
import { type ProgressParts, progressPartsOf } from '../recording-receiver.js';
import { valueOf } from '../result.js';
import { syncInstantOf } from '../sync-instants.js';
import { WhenOutcome } from './when-outcome.js';

// What a stored progress holds besides its key. The key is always the key of
// user 1 in the game fit.
export interface StoredProgress {
  readonly highScore: number | null;
  readonly updatedAt: SyncInstant;
  readonly results: readonly LevelResult[];
}

// The parts of a stored progress, each one as the caller may get it wrong.
type StoredParts = { readonly [part in keyof ProgressParts]: unknown };

// The progress values that the border receives from one delivery.
type ReceivedProgress = ReturnType<typeof receiveProgressOf>;

type Refusal = Error | (new (message?: string) => Error);

// Testing API of the aggregate root PlayerProgress (#404, API-NFR-01). The
// root has no collaborator, so it needs no test double. The Testing API
// holds the two things that every case shares: how a test builds the root
// (start(), restore() and the Object Mother) and how it reads the root (its
// delivery, as the border does). A case names neither. The given steps build
// the state that a case starts from, and each returns the Testing API. The
// when steps are async and return the Testing API, as the when steps of the
// use cases do (#254), and each one keeps its outcome in a WhenOutcome. A
// when step that a caller gets wrong, as the types forbid it, takes unknown
// values and passes them to the root as they are: the guard of the root
// throws a TypeError, and a then step reads it. A then step reads the root
// through its delivery. A then step fails when no when step ran, and a when
// step fails when no progress exists to act on.
export class PlayerProgressTestApi {
  // The instant of the first sync of a test.
  static readonly START: SyncInstant = ProgressMother.START;
  // Five minutes after START.
  static readonly LATER: SyncInstant = ProgressMother.FIVE_MINUTES_LATER;
  // Ten minutes after START.
  static readonly LATEST: SyncInstant = syncInstantOf(
    new Date(new Date('2026-11-06T10:00:00.000Z').getTime() + 2 * ProgressMother.FIVE_MINUTES_MS),
  );
  // The key of every progress of this Testing API: user 1 in the game fit.
  static readonly KEY: ProgressKey = ProgressMother.key(1, 'fit');
  // A Date is not a SyncInstant. The types forbid it, so it is a defect of
  // the caller.
  static readonly NOT_AN_INSTANT: unknown = new Date('2026-11-06T10:05:00.000Z');

  // A Score from its points, for a case that hands the root a real Score
  // with a wrong instant.
  static scoreOf(points: number): Score {
    return valueOf(Score.of(points));
  }

  private progress: PlayerProgress | undefined;
  private original: PlayerProgress | undefined;
  private other: PlayerProgress | undefined;
  private forward: boolean | undefined;
  private backward: boolean | undefined;
  private border: ReceivedProgress | undefined;
  private readonly outcome = new WhenOutcome<void>();

  // A new progress of user 1 in the game fit, with no score and no result.
  givenAStartedProgress(): this {
    this.progress = ProgressMother.startedBy(1, 'fit');
    return this;
  }

  // A progress that holds this stored state, restored as the repository does.
  givenAProgressRestoredFrom(stored: StoredProgress): this {
    this.progress = this.restored(stored);
    return this;
  }

  // The started progress records this score at the instant.
  givenAHighScoreOf(points: number, at: SyncInstant): this {
    this.progressOf().recordScore(PlayerProgressTestApi.scoreOf(points), at);
    return this;
  }

  // The started progress records each result, in order, at the instant.
  givenTheLevelResults(results: readonly LevelResult[], at: SyncInstant): this {
    for (const result of results) {
      this.progressOf().recordLevel(result, at);
    }
    return this;
  }

  // Starts a progress with the key and the instant as the caller gave them.
  // The key and the instant may be wrong, as the types forbid it.
  async whenStartingWith(key: unknown, at: unknown): Promise<this> {
    await this.outcome.record(() => {
      this.progress = PlayerProgress.start(key as ProgressKey, at as SyncInstant);
      return Promise.resolve();
    });
    return this;
  }

  async whenRecordingTheScore(points: number, at: SyncInstant): Promise<this> {
    const progress = this.progressOf();
    await this.outcome.record(() => {
      progress.recordScore(PlayerProgressTestApi.scoreOf(points), at);
      return Promise.resolve();
    });
    return this;
  }

  // Records the score and the instant as the caller gave them. Both may be
  // wrong, as the types forbid it.
  async whenRecordingTheScoreAs(score: unknown, at: unknown): Promise<this> {
    const progress = this.progressOf();
    await this.outcome.record(() => {
      progress.recordScore(score as Score, at as SyncInstant);
      return Promise.resolve();
    });
    return this;
  }

  async whenRecordingTheLevel(result: LevelResult, at: SyncInstant): Promise<this> {
    return this.whenRecordingTheLevels([result], at);
  }

  // Records each result, in order, at the instant.
  async whenRecordingTheLevels(results: readonly LevelResult[], at: SyncInstant): Promise<this> {
    const progress = this.progressOf();
    await this.outcome.record(() => {
      for (const result of results) {
        progress.recordLevel(result, at);
      }
      return Promise.resolve();
    });
    return this;
  }

  // Records the result and the instant as the caller gave them. Both may be
  // wrong, as the types forbid it.
  async whenRecordingTheLevelAs(result: unknown, at: unknown): Promise<this> {
    const progress = this.progressOf();
    await this.outcome.record(() => {
      progress.recordLevel(result as LevelResult, at as SyncInstant);
      return Promise.resolve();
    });
    return this;
  }

  // Restores the progress of user 1 in the game fit from this stored state.
  async whenRestoring(stored: StoredProgress): Promise<this> {
    await this.outcome.record(() => {
      this.progress = this.restored(stored);
      return Promise.resolve();
    });
    return this;
  }

  // Restores a progress from a valid stored state, with the parts of the
  // call in place of the valid ones. A part may be wrong, as the types
  // forbid it, and an undefined part replaces the valid one too.
  async whenRestoringWithThePart(broken: Partial<StoredParts>): Promise<this> {
    const valid: StoredParts = {
      key: PlayerProgressTestApi.KEY,
      highScore: PlayerProgressTestApi.scoreOf(1),
      updatedAt: PlayerProgressTestApi.START,
      results: [],
    };
    const parts = { ...valid, ...broken };
    await this.outcome.record(() => {
      this.progress = PlayerProgress.restore(
        parts.key as ProgressKey,
        parts.highScore as Score | null,
        parts.updatedAt as SyncInstant,
        parts.results as readonly LevelResult[],
      );
      return Promise.resolve();
    });
    return this;
  }

  // Restores a second progress from the parts that the first one delivers.
  async whenRestoringFromTheDeliveredParts(): Promise<this> {
    const progress = this.progressOf();
    await this.outcome.record(() => {
      const { key, highScore, updatedAt, results } = progressPartsOf(progress);
      this.original = progress;
      this.progress = PlayerProgress.restore(key, highScore, updatedAt, results);
      return Promise.resolve();
    });
    return this;
  }

  // The progress delivers its parts to a receiver once. The step records only
  // that the delivery does not throw. Each then step reads a new delivery.
  async whenTheProgressDelivers(): Promise<this> {
    const progress = this.progressOf();
    await this.outcome.record(() => {
      progressPartsOf(progress);
      return Promise.resolve();
    });
    return this;
  }

  // The border receives the values of the delivery.
  async whenTheBorderReceivesTheDelivery(): Promise<this> {
    const progress = this.progressOf();
    await this.outcome.record(() => {
      this.border = receiveProgressOf(progress);
      return Promise.resolve();
    });
    return this;
  }

  // The border changes the list of results that it received: it empties the
  // list. The progress keeps its own results, so a then step still reads them.
  async whenTheBorderChangesTheListItReceived(): Promise<this> {
    const progress = this.progressOf();
    await this.outcome.record(() => {
      progress.deliverTo({
        receive(_key, _highScore, _updatedAt, results) {
          (results as LevelResult[]).splice(0);
        },
      });
      return Promise.resolve();
    });
    return this;
  }

  // Compares the progress, in both directions, with a new progress of the
  // user in the game.
  async whenComparingWithANewProgressOf(user: number, gameId: string): Promise<this> {
    const progress = this.progressOf();
    await this.outcome.record(() => {
      const other = ProgressMother.startedBy(user, gameId);
      this.other = other;
      this.forward = progress.equals(other);
      this.backward = other.equals(progress);
      return Promise.resolve();
    });
    return this;
  }

  thenTheKeyIsKept(): void {
    expect(this.parts().key.equals(PlayerProgressTestApi.KEY)).toBe(true);
  }

  thenThereIsNoHighScore(): void {
    expect(this.parts().highScore).toBeNull();
  }

  // A score of 0 is a score, so a zero high score is not null.
  thenTheHighScoreIs(points: number): void {
    const { highScore } = this.parts();
    expect(highScore).not.toBeNull();
    expect(highScore?.equals(PlayerProgressTestApi.scoreOf(points))).toBe(true);
  }

  thenUpdatedAtIs(at: SyncInstant): void {
    expect(this.parts().updatedAt).toEqual(at);
  }

  thenTheResultsAre(results: readonly LevelResult[]): void {
    expect(this.parts().results).toEqual(results);
  }

  // The result at the index is the very object that a test gave, not a copy.
  thenTheResultAtIsTheVeryResult(index: number, result: LevelResult): void {
    expect(this.parts().results[index]).toBe(result);
  }

  // The result at the index is not the object that a test gave.
  thenTheResultAtIsNotTheVeryResult(index: number, result: LevelResult): void {
    expect(this.parts().results[index]).not.toBe(result);
  }

  // The last when step rejected with this error, or with an error of this
  // class. The step reads that rejection, so the next when step does not
  // throw it again.
  thenTheCallIsRefusedWith(error: Refusal): void {
    const rejection = this.outcome.rejection();
    expect(() => {
      throw rejection;
    }).toThrow(error);
  }

  // The restored progress is a new object that holds the same data as the
  // progress that delivered the parts.
  thenTheRestoredProgressIsANewObject(): void {
    this.outcome.ran();
    expect(this.progressOf()).not.toBe(this.originalOf());
  }

  thenTheRestoredProgressIsTheSameProgress(): void {
    this.outcome.ran();
    expect(this.progressOf().equals(this.originalOf())).toBe(true);
  }

  thenTheRestoredProgressHoldsTheSameParts(): void {
    this.outcome.ran();
    expect(progressPartsOf(this.progressOf())).toEqual(progressPartsOf(this.originalOf()));
  }

  // The border receives the value of each part: the user and the game of the
  // key, the numbers of the score and the instant, and the four values of each
  // level result.
  thenTheBorderReceives(values: ReceivedProgress): void {
    this.outcome.ran();
    expect(this.border).toEqual(values);
  }

  thenTheyAreTheSameProgress(): void {
    this.outcome.ran();
    expect(this.otherOf()).not.toBe(this.progressOf());
    expect(this.forward).toBe(true);
    expect(this.backward).toBe(true);
  }

  thenTheyAreNotTheSameProgress(): void {
    this.outcome.ran();
    expect(this.otherOf()).not.toBe(this.progressOf());
    expect(this.forward).toBe(false);
    expect(this.backward).toBe(false);
  }

  // The parts that one delivery of the progress gives. A rejection that a
  // then step read does not stop a read of the progress that kept its state.
  private parts(): ProgressParts {
    this.outcome.ran();
    return progressPartsOf(this.progressOf());
  }

  private restored({ highScore, updatedAt, results }: StoredProgress): PlayerProgress {
    return PlayerProgress.restore(
      PlayerProgressTestApi.KEY,
      highScore === null ? null : PlayerProgressTestApi.scoreOf(highScore),
      updatedAt,
      results,
    );
  }

  private progressOf(): PlayerProgress {
    if (this.progress === undefined) {
      throw new Error('Give a progress before the when step.');
    }
    return this.progress;
  }

  private originalOf(): PlayerProgress {
    if (this.original === undefined) {
      throw new Error('Restore the progress from its delivered parts before this then step.');
    }
    return this.original;
  }

  private otherOf(): PlayerProgress {
    if (this.other === undefined) {
      throw new Error('Compare the progress with another before this then step.');
    }
    return this.other;
  }
}
