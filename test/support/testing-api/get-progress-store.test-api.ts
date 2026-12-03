import { DrizzleProgressRepository } from '../../../src/adapters/persistence/drizzle-progress-repository.js';
import { GetProgressUseCase } from '../../../src/application/progress/get-progress.use-case.js';
import type { ProgressProblem } from '../../../src/application/progress/progress-problem.js';
import type { PlayerProgress } from '../../../src/domain/progress/player-progress.js';
import { Score } from '../../../src/domain/progress/score.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { ProgressMother } from '../object-mother/progress-mother.js';
import { UserMother } from '../object-mother/user-mother.js';
import { progressPartsOf } from '../recording-receiver.js';
import { valueOf } from '../result.js';
import { openStoreWith, type StoredProgressRows } from '../stored-progress-rows.js';
import { syncInstantOf } from '../sync-instants.js';
import { WhenOutcome } from './when-outcome.js';

// Testing API of GetProgressUseCase on the real store (API-FR-02, #135). It
// builds the use case with DrizzleProgressRepository on an in-memory PGlite
// store, which the when step opens and closes. Every read is of user 1. A
// then step fails when no when step ran.
export class GetProgressStoreTestApi {
  private readonly rows: StoredProgressRows[] = [];
  private readonly outcome = new WhenOutcome<Result<PlayerProgress, ProgressProblem>>();

  givenTheStoreHolds(rows: StoredProgressRows): this {
    this.rows.push(rows);
    return this;
  }

  async whenGettingTheProgressOf(gameId: string): Promise<this> {
    const database = await openStoreWith(this.rows);
    try {
      const getProgress = new GetProgressUseCase(new DrizzleProgressRepository(database.db));
      await this.outcome.record(() =>
        getProgress.execute({ userId: UserMother.id(1), gameId: ProgressMother.gameId(gameId) }),
      );
    } finally {
      await database.close();
    }
    return this;
  }

  // The progress that the use case gives holds the values of the rows.
  thenTheProgressHolds(rows: StoredProgressRows): void {
    const answer = this.outcome.value();
    expect(answer.ok).toBe(true);
    expect(progressPartsOf(answer.ok ? answer.value : null)).toEqual({
      key: ProgressMother.key(1, rows.gameId),
      highScore: rows.highScore === null ? null : valueOf(Score.of(rows.highScore)),
      updatedAt: syncInstantOf(rows.updatedAt),
      results: rows.results.map((values) => ProgressMother.levelResult(values)),
    });
  }
}
