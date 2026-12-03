import { sql } from 'drizzle-orm';
import { DrizzleProgressRepository } from '../../src/adapters/persistence/drizzle-progress-repository.js';
import { SyncProgressUseCase } from '../../src/application/progress/sync-progress.use-case.js';
import { GameId } from '../../src/domain/shared/game-id.js';
import { ProgressKey } from '../../src/domain/progress/progress-key.js';
import { Score } from '../../src/domain/progress/score.js';
import { UserId } from '../../src/domain/shared/user-id.js';
import { FixedClock } from '../support/fixed-clock.js';
import { heldLevels } from '../support/held-levels.js';
import { progressPartsOf } from '../support/recording-receiver.js';
import { openStoreOfUser1 } from '../support/stored-progress-rows.js';
import { syncInstantOf } from '../support/sync-instants.js';
import type { TestDatabase } from '../support/test-database.js';
import { testUserId } from '../support/user-ids.js';
import { valueOf } from '../support/result.js';

const ADA = valueOf(UserId.from(testUserId(1)));
const FIT = valueOf(GameId.of('fit'));
const ADA_FIT = ProgressKey.of(ADA, FIT);
const AT = syncInstantOf(new Date('2026-11-06T10:00:00.000Z'));

// The boot and the migrations of PGlite take seconds on a loaded machine,
// so a hook pays them.
let database: TestDatabase;

beforeEach(async () => {
  database = await openStoreOfUser1();
});

afterEach(async () => {
  await database.close();
});

async function countProgressRows(): Promise<number | undefined> {
  const result = await database.db.execute<{ count: number }>(
    sql`select count(*)::int as count from progress`,
  );
  return result.rows[0]?.count;
}

// API-FR-02: SyncProgress with its real repository on PGlite
// (R-database-harness).
describe('SyncProgressUseCase with DrizzleProgressRepository', () => {
  // The advisory lock makes the second sync read what the first one saved,
  // and the domain keeps the highest score (API-FR-02). PGlite runs one
  // session, so this test shows the result, not the lock under real
  // concurrent Postgres sessions.
  it('should_keep_highest_score_when_two_syncs_of_same_game_overlap', async () => {
    const repository = new DrizzleProgressRepository(database.db);
    const sync = new SyncProgressUseCase(repository, heldLevels([]), new FixedClock(AT));
    const syncRequest = (score: number) => ({
      userId: ADA,
      gameId: FIT,
      score: valueOf(Score.of(score)),
      results: [],
    });

    await Promise.all([sync.execute(syncRequest(500)), sync.execute(syncRequest(100))]);

    expect(
      progressPartsOf(await repository.find(ADA_FIT))?.highScore?.equals(valueOf(Score.of(500))),
    ).toBe(true);
    expect(await countProgressRows()).toBe(1);
  });
});
