import { DrizzleLevelRepository } from '../../../src/adapters/persistence/drizzle-level-repository.js';
import { DrizzleProgressRepository } from '../../../src/adapters/persistence/drizzle-progress-repository.js';
import { levels } from '../../../src/adapters/persistence/schema.js';
import { type LevelResultValues, receiveValueOf } from '../../../src/adapters/received.js';
import type { LevelFinder } from '../../../src/application/ports/level-repository.js';
import type { ProgressProblem } from '../../../src/application/progress/progress-problem.js';
import type { ProgressView } from '../../../src/application/progress/progress-view.js';
import {
  type SyncProgressRequest,
  SyncProgressUseCase,
} from '../../../src/application/progress/sync-progress.use-case.js';
import { Score } from '../../../src/domain/progress/score.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { FixedClock } from '../fixed-clock.js';
import { heldLevels } from '../held-levels.js';
import { levelJson, levelValidators } from '../level-format.js';
import { ProgressMother } from '../object-mother/progress-mother.js';
import { UserMother } from '../object-mother/user-mother.js';
import { valueOf } from '../result.js';
import {
  openStoreOfUser1,
  type StoredProgressRows,
  storeARowWithAFaultyUpdatedAt,
  storedRowsOf,
  storeRows,
} from '../stored-progress-rows.js';
import type { TestDatabase } from '../test-database.js';
import { WhenOutcome } from './when-outcome.js';

// Testing API of SyncProgressUseCase on the real store (API-FR-02, DS-6,
// decision 11). It builds the use case with DrizzleProgressRepository on an
// in-memory PGlite store, which a hook of the test opens and closes. A sync
// of a level result also reads its level through DrizzleLevelRepository, with
// the LevelValidators that the composition root registers. A sync of a score reads
// no level. The when step writes the given rows first. Every sync is of user
// 1, five minutes after ProgressMother.START. A then step reads the answer of
// the when step and the progress rows that the store held after it. A then
// step fails when no when step ran.
export class SyncProgressStoreTestApi {
  private database: TestDatabase | undefined;
  private readonly rows: StoredProgressRows[] = [];
  private readonly levelRows: (typeof levels.$inferInsert)[] = [];
  private readonly faultyRows: { gameId: string; highScore: number | null }[] = [];
  private readonly outcome = new WhenOutcome<Result<ProgressView, ProgressProblem>>();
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

  // Writes the row of the format example of hexa-fit with an empty section
  // and no check, as a manual change of the database can write it. The row
  // breaks a section rule (#147).
  givenAStoredLevelRowWithABrokenSection(levelId: string): this {
    this.levelRows.push({ ...levelJson('hexa-fit', levelId), section: {} });
    return this;
  }

  // Writes a progress row whose updated_at the store keeps as 'infinity',
  // as a manual change of the database can leave it. The row breaks the
  // rule of the sync instant (#447), so it never comes from the API.
  givenTheStoreHoldsARowWhoseUpdatedAtBreaksItsRule(
    gameId: string,
    highScore: number | null,
  ): this {
    this.faultyRows.push({ gameId, highScore });
    return this;
  }

  async whenSyncingAScore(gameId: string, score: number): Promise<this> {
    return this.when(heldLevels([]), [
      {
        userId: UserMother.id(1),
        gameId: ProgressMother.gameId(gameId),
        score: valueOf(Score.of(score)),
        results: [],
      },
    ]);
  }

  // Two syncs of a score of the same game run at the same time on one use
  // case. The answer is the first one that is not ok, else the first.
  async whenTwoScoresOfTheSameGameOverlap(
    gameId: string,
    first: number,
    second: number,
  ): Promise<this> {
    const requests = [first, second].map((score) => ({
      userId: UserMother.id(1),
      gameId: ProgressMother.gameId(gameId),
      score: valueOf(Score.of(score)),
      results: [],
    }));
    return this.when(heldLevels([]), requests);
  }

  // The sync reads the level of the result through the real level store.
  async whenSyncingAResult(gameId: string, result: LevelResultValues): Promise<this> {
    return this.when(new DrizzleLevelRepository(this.store().db, levelValidators()), [
      {
        userId: UserMother.id(1),
        gameId: ProgressMother.gameId(gameId),
        results: [ProgressMother.levelResult(result)],
      },
    ]);
  }

  thenTheSyncFailsWithAnUnknownLevel(result: LevelResultValues): void {
    expect(this.outcome.value()).toEqual({
      ok: false,
      error: { kind: 'unknown-level', result: ProgressMother.levelResult(result) },
    });
  }

  thenTheStoreHoldsNoProgress(): void {
    this.outcome.ran();
    expect(this.stored).toBeNull();
  }

  // A stored value that breaks its rule is a server fault, so the sync
  // rejects with an Error and gives no answer (decision 11).
  thenTheSyncRejectsWith(message: string): void {
    expect(this.outcome.rejection()).toEqual(new Error(message));
  }

  // The syncs gave an answer and the store holds one progress row of the
  // game, with this high score. The primary key of the table keeps one row
  // of a user and a game.
  thenTheStoreHoldsTheHighScore(score: number): void {
    expect(this.outcome.value().ok).toBe(true);
    expect(this.stored?.highScore).toBe(score);
  }

  thenTheStoreStillHolds(rows: StoredProgressRows): void {
    this.outcome.ran();
    expect(this.stored).toEqual(rows);
  }

  private async when(finder: LevelFinder, requests: readonly SyncProgressRequest[]): Promise<this> {
    const database = this.store();
    await storeRows(database, this.rows);
    for (const { gameId, highScore } of this.faultyRows) {
      await storeARowWithAFaultyUpdatedAt(database, gameId, highScore);
    }
    if (this.levelRows.length > 0) {
      await database.db.insert(levels).values(this.levelRows);
    }
    const sync = new SyncProgressUseCase(
      new DrizzleProgressRepository(database.db),
      finder,
      new FixedClock(ProgressMother.FIVE_MINUTES_LATER),
    );
    await this.outcome.record(async () => {
      const answers = await Promise.all(requests.map((request) => sync.execute(request)));
      return answers.find((answer) => !answer.ok) ?? answers[0];
    });
    this.stored = await storedRowsOf(database, receiveValueOf(requests[0].gameId));
    return this;
  }

  private store(): TestDatabase {
    if (this.database === undefined) {
      throw new Error('Open the store before the when step.');
    }
    return this.database;
  }
}
