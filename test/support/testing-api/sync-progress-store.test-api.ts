import { DrizzleProgressRepository } from '../../../src/adapters/persistence/drizzle-progress-repository.js';
import type { ProgressProblem } from '../../../src/application/progress/progress-problem.js';
import { SyncProgressUseCase } from '../../../src/application/progress/sync-progress.use-case.js';
import type { PlayerProgress } from '../../../src/domain/progress/player-progress.js';
import { Score } from '../../../src/domain/progress/score.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { FixedClock } from '../fixed-clock.js';
import { heldLevels } from '../held-levels.js';
import { ProgressMother } from '../object-mother/progress-mother.js';
import { UserMother } from '../object-mother/user-mother.js';
import { valueOf } from '../result.js';
import {
  openStoreOfUser1,
  type StoredProgressRows,
  storedRowsOf,
  storeRows,
} from '../stored-progress-rows.js';
import type { TestDatabase } from '../test-database.js';
import { WhenOutcome } from './when-outcome.js';

// Testing API of SyncProgressUseCase on the real store (API-FR-02, decision
// 11). It builds the use case with DrizzleProgressRepository on an in-memory
// PGlite store, which a hook of the test opens and closes. The when step
// writes the given rows first. Every sync is of user 1, five minutes after
// ProgressMother.START, and sends no level result, so it reads no level. A
// then step reads the answer of the when step and the rows that the store
// held after it. A then step fails when no when step ran.
export class SyncProgressStoreTestApi {
  private database: TestDatabase | undefined;
  private readonly rows: StoredProgressRows[] = [];
  private readonly outcome = new WhenOutcome<Result<PlayerProgress, ProgressProblem>>();
  private stored: StoredProgressRows | null = null;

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

  async whenSyncingAScore(gameId: string, score: number): Promise<this> {
    const database = this.store();
    await storeRows(database, this.rows);
    const sync = new SyncProgressUseCase(
      new DrizzleProgressRepository(database.db),
      heldLevels([]),
      new FixedClock(ProgressMother.FIVE_MINUTES_LATER),
    );
    await this.outcome.record(() =>
      sync.execute({
        userId: UserMother.id(1),
        gameId: ProgressMother.gameId(gameId),
        score: valueOf(Score.of(score)),
        results: [],
      }),
    );
    this.stored = await storedRowsOf(database, gameId);
    return this;
  }

  // A stored value that breaks its rule is a server fault, so the sync
  // rejects with an Error and gives no answer (decision 11).
  thenTheSyncRejectsWith(message: string): void {
    expect(this.outcome.rejection()).toEqual(new Error(message));
  }

  thenTheStoreStillHolds(rows: StoredProgressRows): void {
    this.outcome.ran();
    expect(this.stored).toEqual(rows);
  }

  private store(): TestDatabase {
    if (this.database === undefined) {
      throw new Error('Open the store before the when step.');
    }
    return this.database;
  }
}
