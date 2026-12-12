import { type ProgressKeyValues, receiveProgressKeyOf } from '../../src/adapters/received.js';
import {
  type LevelResultRow,
  ProgressRowMapper,
} from '../../src/adapters/persistence/progress-row.mapper.js';
import type {
  ProgressChange,
  ProgressRepository,
} from '../../src/application/ports/progress-repository.js';
import type { PlayerProgress } from '../../src/domain/progress/player-progress.js';
import type { ProgressKey } from '../../src/domain/progress/progress-key.js';
import { err, ok, type Result } from '../../src/domain/shared/result.js';
import type { ProgressRows } from './progress-rows.js';
import { progressPartsOf } from './recording-receiver.js';

// Test double for the ProgressRepository port. It keeps the rows of one
// progress per ProgressKey, written and read through ProgressRowMapper, as
// the Drizzle adapter keeps rows. So each progress that it gives is a new
// copy. It applies no domain rule: the aggregate does.
//
// The Drizzle adapter fails with unknown-user when the foreign key to
// users.id rejects a write (#137). The fake has no users table. It takes
// the ids of the users that it knows, and a save for another user fails
// in the same way. Without ids it knows every user, so a test that needs
// no user store does not build one.
export class InMemoryProgressRepository implements ProgressRepository {
  private readonly rowsByKey = new Map<string, ProgressRows>();
  private readonly knownUserIds: ReadonlySet<string> | null;
  // The last update of each key. A new update of the key waits for it, as
  // the advisory lock of the Drizzle adapter makes a second sync wait.
  private readonly lastUpdateByKey = new Map<string, Promise<unknown>>();

  constructor(knownUserIds?: Iterable<string>) {
    this.knownUserIds =
      knownUserIds === undefined
        ? null
        : new Set(Array.from(knownUserIds, (id) => id.toLowerCase()));
  }

  // A stored value that breaks its rule rejects the read, as in the Drizzle
  // adapter.
  async find(key: ProgressKey): Promise<PlayerProgress | null> {
    const rows = this.rowsByKey.get(textOf(receiveProgressKeyOf(key)));
    return rows === undefined
      ? null
      : ProgressRowMapper.toAggregate(rows.progress, rows.levelResults);
  }

  update(
    key: ProgressKey,
    change: ProgressChange,
  ): Promise<Result<PlayerProgress, 'unknown-user'>> {
    const text = textOf(receiveProgressKeyOf(key));
    const previous = this.lastUpdateByKey.get(text) ?? Promise.resolve();
    const current = previous
      .catch(() => undefined)
      .then(async () => {
        // The read awaits, as a database read does. So an update without
        // the wait above would let another update run in between.
        const stored = await this.find(key);
        const changed = change(stored);
        if (!this.knows(key)) {
          return err('unknown-user' as const);
        }
        this.storeRows({
          progress: ProgressRowMapper.toProgressRow(changed),
          levelResults: ProgressRowMapper.toLevelResultRows(changed),
        });
        return ok(changed);
      });
    this.lastUpdateByKey.set(text, current);
    return current;
  }

  // Writes the rows of one progress as they are, with no check, as a manual
  // change of the database can write them. So a test can store a row that
  // breaks a rule. The rows take the place of the stored rows of their key.
  // The level results stay by levelId, as the port promises.
  storeRows({ progress, levelResults }: ProgressRows): void {
    this.rowsByKey.set(textOf(progress), {
      progress,
      levelResults: levelResults.toSorted(byLevelId),
    });
  }

  // The rows of every stored progress, as they are.
  all(): ProgressRows[] {
    return [...this.rowsByKey.values()];
  }

  // Removes every row.
  clear(): void {
    this.rowsByKey.clear();
  }

  private knows(key: ProgressKey): boolean {
    return this.knownUserIds === null || this.knownUserIds.has(receiveProgressKeyOf(key).userId);
  }

  // Not part of the port. A test seeds a stored progress with it, for
  // example the tests of GetProgress. It runs through update().
  async save(progress: PlayerProgress): Promise<void> {
    await this.update(progressPartsOf(progress).key, () => progress);
  }
}

// The text of a map key. JSON keeps the two values apart, whatever
// characters they hold.
function textOf({ userId, gameId }: ProgressKeyValues): string {
  return JSON.stringify([userId, gameId]);
}

// Text order by UTF-16 code unit. For ASCII levelId values it is the order
// of a Postgres text column with the C collation.
function byLevelId(left: LevelResultRow, right: LevelResultRow): number {
  if (left.levelId === right.levelId) {
    return 0;
  }
  return left.levelId < right.levelId ? -1 : 1;
}
