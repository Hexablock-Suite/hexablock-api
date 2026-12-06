import { and, eq, getTableColumns, isNotNull } from 'drizzle-orm';
import type { LeaderboardEntry } from '../../application/ports/leaderboard-entry.js';
import type {
  GlobalBoardReader,
  PlayerResultsEntry,
} from '../../application/ports/global-board-reader.js';
import type { LevelBoardReader } from '../../application/ports/level-board-reader.js';
import type { GameId } from '../../domain/shared/game-id.js';
import type { LevelId } from '../../domain/shared/level-id.js';
import type { LevelResult } from '../../domain/progress/level-result.js';
import { BoardEntry } from '../../domain/progress/ranked-board.js';
import { Score } from '../../domain/progress/score.js';
import { UserId } from '../../domain/shared/user-id.js';
import { Username } from '../../domain/shared/username.js';
import { buildLevelResult } from '../built.js';
import type { LevelResultValues } from '../received.js';
import { receiveValueOf } from '../received.js';
import type { PersistenceDatabase } from './drizzle-user-repository.js';
import { levelResults, progress, users } from './schema.js';
import { storedValue } from './stored-value.js';

// Adapter of the GlobalBoardReader and LevelBoardReader ports over the
// progress and level_results tables of DS-5 (API-FR-03). One class serves
// both ports, because both read the same tables (#218). Each read joins the
// users table on the userId of a row and reads only its username column, so
// each entry names the account of the player (#230). Every progress row
// refers to a users row, so the join drops no row. It filters by gameId and
// by level, and it groups the stored results of the standings by player; it
// adds no totals and no order: the totals of a standing are added up in
// Standing.of() of the domain, and the use case orders the entries with the
// comparisons of the domain (classes.md decision 2). A stored value that
// breaks a rule of the domain is a server fault, so the reader throws.
export class DrizzleLeaderboardReader implements GlobalBoardReader, LevelBoardReader {
  constructor(private readonly db: PersistenceDatabase) {}

  async levelResults(gameId: GameId, levelId: LevelId): Promise<LeaderboardEntry<LevelResult>[]> {
    const rows = await this.db
      .select({ ...getTableColumns(levelResults), username: users.username })
      .from(levelResults)
      .innerJoin(users, eq(users.id, levelResults.userId))
      .where(
        and(
          eq(levelResults.gameId, receiveValueOf(gameId)),
          eq(levelResults.levelId, receiveValueOf(levelId)),
        ),
      );
    // The reader builds the four value objects of each stored result.
    return rows.map((row) => {
      const stored = rowsOf('level_results', row.userId);
      return BoardEntry.of(
        storedValue(UserId.from(row.userId), stored),
        usernameOf(row.userId, row.username),
        storedValue(buildLevelResult(row), stored),
      );
    });
  }

  async highScores(gameId: GameId): Promise<LeaderboardEntry<Score>[]> {
    const rows = await this.db
      .select({
        userId: progress.userId,
        username: users.username,
        highScore: progress.highScore,
      })
      .from(progress)
      .innerJoin(users, eq(users.id, progress.userId))
      .where(and(eq(progress.gameId, receiveValueOf(gameId)), isNotNull(progress.highScore)));
    // The where clause keeps no null. The check only narrows the type.
    return rows.flatMap(({ userId, username, highScore }) => {
      if (highScore === null) return [];
      const stored = rowsOf('progress', userId);
      return [
        BoardEntry.of(
          storedValue(UserId.from(userId), stored),
          usernameOf(userId, username),
          storedValue(Score.of(highScore), stored),
        ),
      ];
    });
  }

  // One group of results per player. A player has one users row, so every
  // row of one group holds the same name; the group takes the name of its
  // first row. The group adds no total up: the domain does (Standing.of(),
  // #330). The read keeps no order: the use case ranks the entries.
  async standings(gameId: GameId): Promise<PlayerResultsEntry[]> {
    const rows = await this.db
      .select({ ...getTableColumns(levelResults), username: users.username })
      .from(levelResults)
      .innerJoin(users, eq(users.id, levelResults.userId))
      .where(eq(levelResults.gameId, receiveValueOf(gameId)));
    const groups = new Map<string, { username: string; results: LevelResult[] }>();
    for (const row of rows) {
      const group = groups.get(row.userId);
      if (group === undefined) {
        groups.set(row.userId, { username: row.username, results: [storedResultOf(row)] });
      } else {
        group.results.push(storedResultOf(row));
      }
    }
    return [...groups].map(([userId, group]) => {
      const stored = rowsOf('level_results', userId);
      return {
        userId: storedValue(UserId.from(userId), stored),
        username: storedValue(Username.create(group.username), rowsOf('users', userId)),
        results: group.results,
      };
    });
  }
}

// The stored result of one row. A stored value that breaks a rule of the
// domain is a server fault, so the build throws.
function storedResultOf(row: LevelResultRow): LevelResult {
  return storedValue(buildLevelResult(row), rowsOf('level_results', row.userId));
}

// One row of the read of the standings: the columns of the level result and
// the name of the account of the player.
interface LevelResultRow extends LevelResultValues {
  readonly userId: string;
  readonly username: string;
}

// The Username of the users row of a player. A stored name that breaks the
// rule of Username names the users table in its message.
function usernameOf(userId: string, username: string): Username {
  return storedValue(Username.create(username), rowsOf('users', userId));
}

// The rows of one user in one table, as storedValue() names them in the
// message of a broken rule.
function rowsOf(table: 'level_results' | 'progress' | 'users', userId: string): string {
  return `The ${table} rows of user ${userId}`;
}
