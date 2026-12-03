import { DrizzleProgressRepository } from '../../src/adapters/persistence/drizzle-progress-repository.js';
import {
  DrizzleUserRepository,
  type PersistenceDatabase,
} from '../../src/adapters/persistence/drizzle-user-repository.js';
import { levelResults, levels, progress, users } from '../../src/adapters/persistence/schema.js';
import { PasswordHash } from '../../src/domain/user/password-hash.js';
import { User } from '../../src/domain/user/user.js';
import { Username } from '../../src/domain/shared/username.js';
import { BoardMother } from './object-mother/board-mother.js';
import { ProgressMother } from './object-mother/progress-mother.js';
import { UserMother } from './object-mother/user-mother.js';
import { progressOf } from './played-progress.js';
import { progressPartsOf } from './recording-receiver.js';
import { valueOf } from './result.js';
import { testUserId } from './user-ids.js';

// One stored level result as a test names it.
export interface PlayedLevel {
  readonly levelId: string;
  readonly stars: number;
  readonly moves: number;
  readonly elapsedMs: number;
}

// The progress of one player in one game as a test names it: an optional
// high score and the level results.
export interface PlayedGame {
  readonly score?: number;
  readonly levels?: readonly PlayedLevel[];
}

// The accounts and the progresses of the players in a real database, for
// the Testing APIs that run a leaderboard use case with the real reader. It
// stores each value through the repository that writes it in production
// (R-database-harness), and it knows no test double.
export class StoredProgress {
  private readonly accounts = new Set<number>();

  constructor(private readonly db: PersistenceDatabase) {}

  // Empties the tables that the leaderboards and the level store read.
  async empty(): Promise<void> {
    await this.db.delete(levelResults);
    await this.db.delete(progress);
    await this.db.delete(levels);
    await this.db.delete(users);
    this.accounts.clear();
  }

  // Adds the account of player n through DrizzleUserRepository. The account
  // is named username, or player<n> when the test names none.
  async addAccount(player: number, username = BoardMother.usernameText(player)): Promise<void> {
    const account = User.register(
      UserMother.id(player),
      valueOf(Username.create(username)),
      valueOf(PasswordHash.from('scrypt$hash')),
    );
    valueOf(await new DrizzleUserRepository(this.db).add(account));
    this.accounts.add(player);
  }

  // Stores the progress of player n in one game through
  // DrizzleProgressRepository. A player with no account gets one first.
  async addProgress(player: number, gameId: string, played: PlayedGame): Promise<void> {
    if (!this.accounts.has(player)) {
      await this.addAccount(player);
    }
    const stored = progressOf(
      {
        userId: testUserId(player),
        gameId: ProgressMother.gameId(gameId),
        score: played.score,
        results: (played.levels ?? []).map((level) => ProgressMother.levelResult(level)),
      },
      ProgressMother.START,
    );
    const repository = new DrizzleProgressRepository(this.db);
    valueOf(await repository.update(progressPartsOf(stored).key, () => stored));
  }
}
