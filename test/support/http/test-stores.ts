import { InMemoryUserRepository } from '../auth/fakes.js';
import { InMemoryLeaderboardReader } from '../in-memory-leaderboard-reader.js';
import { InMemoryLevelRepository } from '../in-memory-level-repository.js';
import { InMemoryProgressRepository } from '../in-memory-progress-repository.js';
import { levelValidators } from '../level-format.js';

// The stores of one test app or of the provider composition (#498): the
// doubles of the store ports, over one set of rows. The boards read the rows
// of the accounts and of the progresses. No store connects to a database.
// The level store holds the LevelValidators of levelValidators(), which are
// the ones that the composition root registers.
export class TestStores {
  readonly users = new InMemoryUserRepository();
  readonly progress = new InMemoryProgressRepository();
  readonly levels = new InMemoryLevelRepository(levelValidators());
  readonly boards = new InMemoryLeaderboardReader(this.users, this.progress);

  // Removes every row of every store.
  clear(): void {
    this.users.clear();
    this.progress.clear();
    this.levels.clear();
  }
}
