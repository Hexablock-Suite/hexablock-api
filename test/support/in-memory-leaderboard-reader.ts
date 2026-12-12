import { ProgressRowMapper } from '../../src/adapters/persistence/progress-row.mapper.js';
import { UserRowMapper } from '../../src/adapters/persistence/user-row.mapper.js';
import { receiveLevelResultOf, receiveValueOf } from '../../src/adapters/received.js';
import type {
  GlobalBoardReader,
  PlayerResultsEntry,
} from '../../src/application/ports/global-board-reader.js';
import type { LeaderboardEntry } from '../../src/application/ports/leaderboard-entry.js';
import type { LevelBoardReader } from '../../src/application/ports/level-board-reader.js';
import type { LevelResult } from '../../src/domain/progress/level-result.js';
import { BoardEntry } from '../../src/domain/progress/ranked-board.js';
import type { Score } from '../../src/domain/progress/score.js';
import type { GameId } from '../../src/domain/shared/game-id.js';
import type { LevelId } from '../../src/domain/shared/level-id.js';
import type { InMemoryUserRepository } from './auth/fakes.js';
import type { InMemoryProgressRepository } from './in-memory-progress-repository.js';
import { progressPartsOf, userPartsOf } from './recording-receiver.js';

// What the store holds of one player in one game.
interface PlayerOfGame extends PlayerResultsEntry {
  readonly highScore: Score | null;
}

// Test double for the GlobalBoardReader and LevelBoardReader ports. One class
// serves both ports, as DrizzleLeaderboardReader does. It reads the rows of
// the two given stores, so a board shows what a sync stored. It filters by
// game and by level, and it ranks nothing and adds nothing up: the domain
// does. The filters and the join are its own, so no test of it shows the SQL
// of the Drizzle adapter.
export class InMemoryLeaderboardReader implements GlobalBoardReader, LevelBoardReader {
  constructor(
    private readonly users: InMemoryUserRepository,
    private readonly progress: InMemoryProgressRepository,
  ) {}

  async levelResults(gameId: GameId, levelId: LevelId): Promise<LeaderboardEntry<LevelResult>[]> {
    const level = receiveValueOf(levelId);
    return this.playersOf(gameId).flatMap(({ userId, username, results }) =>
      results
        .filter((result) => receiveLevelResultOf(result).levelId === level)
        .map((result) => BoardEntry.of(userId, username, result)),
    );
  }

  async highScores(gameId: GameId): Promise<LeaderboardEntry<Score>[]> {
    return this.playersOf(gameId).flatMap(({ userId, username, highScore }) =>
      highScore === null ? [] : [BoardEntry.of(userId, username, highScore)],
    );
  }

  // A player with no level result gives no entry, as in the Drizzle adapter.
  async standings(gameId: GameId): Promise<PlayerResultsEntry[]> {
    return this.playersOf(gameId)
      .filter(({ results }) => results.length > 0)
      .map(({ userId, username, results }) => ({ userId, username, results }));
  }

  // The players with a progress in the game, each with the name of the
  // account. The row mappers restore the values, as the repositories do. A
  // progress with no account gives no player, as the join of the Drizzle
  // adapter drops it.
  private playersOf(gameId: GameId): PlayerOfGame[] {
    const game = receiveValueOf(gameId);
    const accounts = new Map(this.users.all().map((row) => [row.id, row]));
    return this.progress
      .all()
      .filter(({ progress }) => progress.gameId === game)
      .flatMap(({ progress, levelResults }) => {
        const account = accounts.get(progress.userId);
        if (account === undefined) {
          return [];
        }
        const { id, username } = userPartsOf(UserRowMapper.toEntity(account));
        const { highScore, results } = progressPartsOf(
          ProgressRowMapper.toAggregate(progress, levelResults),
        );
        return [{ userId: id, username, highScore, results }];
      });
  }
}
