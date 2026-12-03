import { and, asc, eq } from 'drizzle-orm';
import type { LevelResultValues } from '../../src/adapters/received.js';
import { levelResults, progress, users } from '../../src/adapters/persistence/schema.js';
import { createTestDatabase, type TestDatabase } from './test-database.js';
import { testUserId } from './user-ids.js';

// The rows of one progress of user 1, as the store keeps them: the progress
// row and its level_results rows, in the order of the levelId.
export interface StoredProgressRows {
  readonly gameId: string;
  readonly highScore: number | null;
  readonly updatedAt: Date;
  readonly results: readonly LevelResultValues[];
}

// Opens an in-memory PGlite store with the account of user 1 and the given
// rows (R-database-harness). A given row can hold what the API no longer
// takes from a client: the store kept it before a rule or a bound existed.
export async function openStoreWith(rows: readonly StoredProgressRows[]): Promise<TestDatabase> {
  const database = await createTestDatabase();
  const userId = testUserId(1);
  await database.db.insert(users).values({
    id: userId,
    username: 'ada',
    usernameKey: 'ada',
    passwordHash: 'scrypt$hash',
  });
  for (const { gameId, highScore, updatedAt, results } of rows) {
    await database.db.insert(progress).values({ userId, gameId, highScore, updatedAt });
    if (results.length > 0) {
      await database.db
        .insert(levelResults)
        .values(results.map((result) => ({ userId, gameId, ...result })));
    }
  }
  return database;
}

// Reads the rows that the store holds for user 1 in one game, or null.
export async function storedRowsOf(
  database: TestDatabase,
  gameId: string,
): Promise<StoredProgressRows | null> {
  const userId = testUserId(1);
  const [row] = await database.db
    .select()
    .from(progress)
    .where(and(eq(progress.userId, userId), eq(progress.gameId, gameId)));
  if (row === undefined) {
    return null;
  }
  const results = await database.db
    .select()
    .from(levelResults)
    .where(and(eq(levelResults.userId, userId), eq(levelResults.gameId, gameId)))
    .orderBy(asc(levelResults.levelId));
  return {
    gameId: row.gameId,
    highScore: row.highScore,
    updatedAt: row.updatedAt,
    results: results.map(({ levelId, stars, moves, elapsedMs }) => ({
      levelId,
      stars,
      moves,
      elapsedMs,
    })),
  };
}
