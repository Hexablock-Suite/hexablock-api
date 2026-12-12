import {
  type LevelRow,
  LevelRowMapper,
  restoredLevel,
} from '../../src/adapters/persistence/level-row.mapper.js';
import { receiveLevelResultOf, receiveValueOf } from '../../src/adapters/received.js';
import type { ListedLevels } from '../../src/application/levels/listed-levels.js';
import type { LevelChange, LevelRepository } from '../../src/application/ports/level-repository.js';
import { StoredLevel, type LevelDefinition } from '../../src/domain/level/level-definition.js';
import type { LevelProblem } from '../../src/domain/level/level-problem.js';
import type { LevelValidators } from '../../src/domain/level/level-validators.js';
import type { GameId } from '../../src/domain/shared/game-id.js';
import type { LevelId } from '../../src/domain/shared/level-id.js';
import type { LevelResult } from '../../src/domain/progress/level-result.js';
import type { Result } from '../../src/domain/shared/result.js';

// Test double for the LevelRepository port. It keeps one row per gameId and
// levelId, written and read through LevelRowMapper, as the Drizzle adapter
// keeps rows. So each level that it gives is a new copy, restored through
// the LevelValidator of its gameId. It applies no level rule: the change does.
export class InMemoryLevelRepository implements LevelRepository {
  private readonly rowsByKey = new Map<string, LevelRow>();
  // The last update of each key. A new update of the key waits for it, as
  // the advisory lock of the Drizzle adapter makes a second update wait.
  private readonly lastUpdateByKey = new Map<string, Promise<unknown>>();

  constructor(private readonly validators: LevelValidators) {}

  list(): Promise<ListedLevels> {
    const rows = [...this.rowsByKey.values()].toSorted(byGameAndLevelId);
    return Promise.resolve(LevelRowMapper.toListedLevels(rows, this.validators));
  }

  // A valid row and a broken row both count, as in the Drizzle adapter.
  holds(gameId: GameId, levelId: LevelId): Promise<boolean> {
    return Promise.resolve(this.rowsByKey.has(keyOf(gameId, levelId)));
  }

  // The levels of every result of one sync (#217), with the answer of the
  // Drizzle adapter: the level of each valid row of the gameId whose levelId
  // a result names, by levelId, each level once.
  async findFor(
    gameId: GameId,
    results: readonly LevelResult[],
  ): Promise<readonly LevelDefinition[]> {
    const levelIds = new Set(results.map((result) => receiveLevelResultOf(result).levelId));
    const game = receiveValueOf(gameId);
    const rows = await Promise.resolve([...this.rowsByKey.values()]);
    return rows
      .filter((row) => row.gameId === game && levelIds.has(row.levelId))
      .toSorted(byGameAndLevelId)
      .flatMap((row) => {
        const level = restoredLevel(row, this.validators);
        return level.ok ? [level.value] : [];
      });
  }

  // Writes one row as it is, with no check, as a manual change of the
  // database can write it. So a test can store a row that breaks a rule (#147).
  storeRow(row: LevelRow): void {
    this.rowsByKey.set(rowKey(row.gameId, row.levelId), row);
  }

  // Every stored row, as it is, also a row that breaks a rule.
  all(): LevelRow[] {
    return [...this.rowsByKey.values()];
  }

  // Removes every row.
  clear(): void {
    this.rowsByKey.clear();
  }

  update(
    gameId: GameId,
    levelId: LevelId,
    change: LevelChange,
  ): Promise<Result<LevelDefinition, LevelProblem>> {
    const key = keyOf(gameId, levelId);
    const previous = this.lastUpdateByKey.get(key) ?? Promise.resolve();
    const current = previous
      .catch(() => undefined)
      .then(async () => {
        // The read awaits, as a database read does. So an update without
        // the wait above would let another update run in between.
        const row = await Promise.resolve(this.rowsByKey.get(key));
        const changed = change(
          row === undefined
            ? StoredLevel.absent()
            : LevelRowMapper.toStoredLevel(row, this.validators),
        );
        if (changed.ok) {
          if (!changed.value.isIdentifiedBy(gameId, levelId)) {
            throw new RangeError('The change must return the level that update() locks.');
          }
          this.rowsByKey.set(key, LevelRowMapper.toRow(changed.value));
        }
        return changed;
      });
    this.lastUpdateByKey.set(key, current);
    return current;
  }
}

// JSON keeps the two values apart, whatever characters they hold.
function keyOf(gameId: GameId, levelId: LevelId): string {
  return rowKey(receiveValueOf(gameId), receiveValueOf(levelId));
}

function rowKey(gameId: string, levelId: string): string {
  return JSON.stringify([gameId, levelId]);
}

// Text order by UTF-16 code unit, first by gameId and then by levelId. For
// ASCII values it is the order of a Postgres text column with the C
// collation.
function byGameAndLevelId(left: LevelRow, right: LevelRow): number {
  return compareText(left.gameId, right.gameId) || compareText(left.levelId, right.levelId);
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}
