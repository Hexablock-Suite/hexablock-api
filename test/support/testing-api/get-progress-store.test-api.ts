import { DrizzleProgressRepository } from '../../../src/adapters/persistence/drizzle-progress-repository.js';
import { GetProgressUseCase } from '../../../src/application/progress/get-progress.use-case.js';
import type { ProgressProblem } from '../../../src/application/progress/progress-problem.js';
import type { ProgressView } from '../../../src/application/progress/progress-view.js';
import { Score } from '../../../src/domain/progress/score.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { ProgressMother } from '../object-mother/progress-mother.js';
import { UserMother } from '../object-mother/user-mother.js';
import { valueOf } from '../result.js';
import { progressPartsOf } from '../recording-receiver.js';
import { openStoreOfUser1, type StoredProgressRows, storeRows } from '../stored-progress-rows.js';
import { syncInstantOf } from '../sync-instants.js';
import type { TestDatabase } from '../test-database.js';
import { WhenOutcome } from './when-outcome.js';

// Testing API of GetProgressUseCase on the real store (API-FR-02, #135). It
// builds the use case with DrizzleProgressRepository on an in-memory PGlite
// store, which a hook of the test opens and closes. The when step writes the
// given rows first. Every read is of user 1. A then step fails when no when
// step ran.
export class GetProgressStoreTestApi {
  private database: TestDatabase | undefined;
  private readonly rows: StoredProgressRows[] = [];
  private readonly outcome = new WhenOutcome<Result<ProgressView, ProgressProblem>>();

  // Opens the store before the test, in a hook: the boot of PGlite and its
  // migrations take seconds on a loaded machine.
  async openTheStore(): Promise<this> {
    this.database = await openStoreOfUser1();
    return this;
  }

  async closeTheStore(): Promise<void> {
    await this.database?.close();
  }

  givenTheStoreHolds(rows: StoredProgressRows): this {
    this.rows.push(rows);
    return this;
  }

  async whenGettingTheProgressOf(gameId: string): Promise<this> {
    const database = this.store();
    await storeRows(database, this.rows);
    const getProgress = new GetProgressUseCase(new DrizzleProgressRepository(database.db));
    await this.outcome.record(() =>
      getProgress.execute({ userId: UserMother.id(1), gameId: ProgressMother.gameId(gameId) }),
    );
    return this;
  }

  // The progress that the use case gives delivers the values of the rows.
  thenTheProgressHolds(rows: StoredProgressRows): void {
    const answer = this.outcome.value();
    expect(answer.ok).toBe(true);
    expect(answer.ok ? progressPartsOf(answer.value) : null).toEqual({
      key: ProgressMother.key(1, rows.gameId),
      highScore: rows.highScore === null ? null : valueOf(Score.of(rows.highScore)),
      updatedAt: syncInstantOf(rows.updatedAt),
      results: rows.results.map((values) => ProgressMother.levelResult(values)),
    });
  }

  private store(): TestDatabase {
    if (this.database === undefined) {
      throw new Error('Open the store before the when step.');
    }
    return this.database;
  }
}
