import { DrizzleLevelRepository } from '../../../src/adapters/persistence/drizzle-level-repository.js';
import type { PersistenceDatabase } from '../../../src/adapters/persistence/drizzle-user-repository.js';
import type { LevelRow } from '../../../src/adapters/persistence/level-row.mapper.js';
import { levels } from '../../../src/adapters/persistence/schema.js';
import { receiveJsonOf } from '../../../src/adapters/received.js';
import {
  type GetLevels,
  GetLevelsUseCase,
} from '../../../src/application/levels/get-levels.use-case.js';
import type {
  ListedLevels,
  UnavailableLevel,
} from '../../../src/application/levels/listed-levels.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { type LevelJson, levelValidators } from '../level-format.js';
import { storeLevel } from '../level-store.js';
import { Arrangements } from './arrangements.js';
import { WhenOutcome } from './when-outcome.js';

// Testing API of GetLevelsUseCase over the real level store (API-FR-04,
// #322). The use case reads the rows through DrizzleLevelRepository, with
// the LevelValidators that the composition root registers. The database is the
// in-memory PGlite database of the test file. A given step can write a row
// with no check, as a manual change of the database can write it. So a test
// sees how the read restores each value of the common part of a level. A
// then step fails when no when step ran.
export class GetLevelsDatabaseTestApi {
  private readonly arrangements = new Arrangements();
  private readonly outcome = new WhenOutcome<Result<ListedLevels, never>>();

  // A step reads the database only when it runs. So a then step with no
  // when step needs no database.
  constructor(private readonly database: () => PersistenceDatabase) {}

  // Empties the levels table, so each test starts with an empty store.
  async emptyTheStore(): Promise<this> {
    await this.database().delete(levels);
    return this;
  }

  // Stores each level through the update of the level store, in order.
  givenTheStoredLevels(stored: readonly LevelJson[]): this {
    for (const json of stored) {
      this.arrangements.add(() => storeLevel(this.levelStore(), json));
    }
    return this;
  }

  // Writes the row of a level of the format with these changes, with no check.
  givenAStoredRowOf(json: LevelJson, changes: Partial<LevelRow>): this {
    const { gameId, levelId, order, version, topology, section } = json;
    const row = { gameId, levelId, order, version, topology, section, ...changes };
    this.arrangements.add(() => this.database().insert(levels).values(row));
    return this;
  }

  async whenGettingTheLevels(): Promise<this> {
    await this.arrangements.run();
    const getLevels: GetLevels = new GetLevelsUseCase(this.levelStore());
    await this.outcome.record(() => getLevels.execute());
    return this;
  }

  // The valid levels, as JSON, in the order of the read.
  thenTheLevelsAre(expected: readonly LevelJson[]): void {
    expect(this.listed().levels.map((level) => receiveJsonOf(level))).toEqual(expected);
  }

  thenTheUnavailableLevelsAre(unavailable: readonly UnavailableLevel[]): void {
    expect(this.listed().unavailable).toEqual(unavailable);
  }

  private levelStore(): DrizzleLevelRepository {
    return new DrizzleLevelRepository(this.database(), levelValidators());
  }

  private listed(): ListedLevels {
    const result = this.outcome.value();
    if (!result.ok) {
      throw new Error('GetLevels has no expected failure.');
    }
    return result.value;
  }
}
