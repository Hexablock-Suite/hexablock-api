import { receiveLevelResultOf } from '../../../src/adapters/received.js';
import { DrizzleLeaderboardReader } from '../../../src/adapters/persistence/drizzle-leaderboard-reader.js';
import { DrizzleLevelRepository } from '../../../src/adapters/persistence/drizzle-level-repository.js';
import type { PersistenceDatabase } from '../../../src/adapters/persistence/drizzle-user-repository.js';
import { levels } from '../../../src/adapters/persistence/schema.js';
import {
  GetLevelLeaderboardUseCase,
  type LevelBoardQuery,
  type LevelLeaderboard,
  type UnknownLevel,
} from '../../../src/application/leaderboard/get-level-leaderboard.use-case.js';
import { GameId } from '../../../src/domain/shared/game-id.js';
import { LevelId } from '../../../src/domain/shared/level-id.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { levelJson, levelValidators } from '../level-format.js';
import { brokenRow, storeLevel } from '../level-repository.contract.js';
import type { Ranked } from '../object-mother/board-mother.js';
import { BoardMother } from '../object-mother/board-mother.js';
import { valueOf } from '../result.js';
import { type PlayedGame, StoredProgress } from '../stored-progress.js';
import { testUserId } from '../user-ids.js';
import { Arrangements } from './arrangements.js';
import { rowsOf } from './get-global-leaderboard.test-api.js';
import { WhenOutcome } from './when-outcome.js';

// One row of the ranked board of a level as a test states it: the player n,
// the level of the result and its values.
export type StoredLevelRow = Ranked<{
  readonly player: number;
  readonly levelId: string;
  readonly stars: number;
  readonly moves: number;
  readonly elapsedMs: number;
}>;

// Testing API of GetLevelLeaderboardUseCase with the real
// DrizzleLeaderboardReader and the real DrizzleLevelRepository over a
// database of the test (API-FR-03). The filters of the board run in the
// reader, so a double of the reader cannot show them. The level store holds
// fit-01 of hexa-fit. A given step stores a progress through its repository,
// or writes a broken level row straight into the database. The when step
// runs execute(). Each when step starts from empty tables. A then step fails
// when no when step ran.
export class GetLevelLeaderboardIntegrationTestApi {
  private readonly stored: StoredProgress;
  private readonly arrangements = new Arrangements();
  private readonly outcome = new WhenOutcome<Result<LevelLeaderboard, UnknownLevel>>();
  private query: LevelBoardQuery | undefined;

  constructor(private readonly db: PersistenceDatabase) {
    this.stored = new StoredProgress(db);
    this.arrangements.add(() => this.stored.empty());
    this.arrangements.add(() => storeLevel(this.levels(), levelJson('hexa-fit', 'fit-01')));
  }

  // Player n stored this progress in the game. A player with no account
  // gets the account player<n> first.
  givenTheProgress(player: number, gameId: string, played: PlayedGame): this {
    this.arrangements.add(() => this.stored.addProgress(player, gameId, played));
    return this;
  }

  // Writes the levels row of a level of hexa-fit with a section that breaks
  // its rule, with no check, as a manual change of the database can write it
  // (#147). The repository refuses to save a broken level.
  givenAStoredLevelRowWithABrokenSection(levelId: string): this {
    this.arrangements.add(() =>
      this.db.insert(levels).values(brokenRow(levelJson('hexa-fit', levelId))),
    );
    return this;
  }

  async whenReadingTheBoardOf(gameId: string, levelId: string): Promise<this> {
    await this.arrangements.run();
    const query = { gameId: valueOf(GameId.of(gameId)), levelId: valueOf(LevelId.of(levelId)) };
    this.query = query;
    const useCase = new GetLevelLeaderboardUseCase(
      new DrizzleLeaderboardReader(this.db),
      this.levels(),
    );
    await this.outcome.record(() => useCase.execute(query));
    return this;
  }

  // The board of the level of the query holds these rows, in this order and
  // with these ranks. The test states each row, so a wrong row fails.
  thenTheBoardIs(rows: readonly StoredLevelRow[]): void {
    const answer = this.outcome.value();
    expect(
      answer.ok
        ? {
            gameId: answer.value.gameId,
            levelId: answer.value.levelId,
            entries: rowsOf(answer.value.entries, (result) => receiveLevelResultOf(result)),
          }
        : answer,
    ).toEqual({
      gameId: this.query?.gameId,
      levelId: this.query?.levelId,
      entries: rows.map(({ rank, player, ...values }) => ({
        rank,
        userId: testUserId(player),
        username: BoardMother.usernameText(player),
        ...values,
      })),
    });
  }

  private levels(): DrizzleLevelRepository {
    return new DrizzleLevelRepository(this.db, levelValidators());
  }
}
