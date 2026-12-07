import type { ListedLevels, UnavailableLevel } from '../../application/levels/listed-levels.js';
import { StoredLevel, type LevelDefinition } from '../../domain/level/level-definition.js';
import { LevelOrder } from '../../domain/level/level-order.js';
import type { LevelValidators } from '../../domain/level/level-validators.js';
import { LevelVersion } from '../../domain/level/level-version.js';
import type { StoredLevelProblem } from '../../domain/level/stored-level.js';
import { TopologyId } from '../../domain/level/topology-id.js';
import { GameId } from '../../domain/shared/game-id.js';
import { LevelId } from '../../domain/shared/level-id.js';
import type { Result } from '../../domain/shared/result.js';
import { receiveJsonOf, receiveValueOf } from '../received.js';
import type { levels } from './schema.js';

export type LevelRow = typeof levels.$inferSelect;

// Turns a levels row into a LevelDefinition and back (DS-6, classes.md
// decision 5). A level is born valid (#77), also from the database:
// restoredLevel() builds the values of the common part and asks
// LevelValidators for the LevelValidator of the row's gameId, which builds the
// section. The mapper never picks a section type, so a new variant with
// level files changes no code here. A row that no LevelValidator accepts is a
// broken row, not a level (#147): toStoredLevel() keeps only its version, when
// the version column passes the rule of LevelVersion, and toListedLevels()
// gives the code of its first broken rule.
// toStoredLevel() builds each state of StoredLevel through its factories,
// and toRow() receives the value of each part, while the section delivers its
// parts as the JSON of the shared level format.
export const LevelRowMapper = {
  toStoredLevel(row: LevelRow, validators: LevelValidators): StoredLevel {
    const level = restoredLevel(row, validators);
    if (level.ok) {
      return StoredLevel.valid(level.value);
    }
    const version = LevelVersion.of(row.version);
    return StoredLevel.broken(version.ok ? version.value : null);
  },

  // Sorts nothing: the rows come in the order of the port.
  toListedLevels(rows: readonly LevelRow[], validators: LevelValidators): ListedLevels {
    const levels: LevelDefinition[] = [];
    const unavailable: UnavailableLevel[] = [];
    for (const row of rows) {
      const level = restoredLevel(row, validators);
      if (level.ok) {
        levels.push(level.value);
      } else {
        unavailable.push({ gameId: row.gameId, levelId: row.levelId, reason: level.error });
      }
    }
    return { levels, unavailable };
  },

  toRow(level: LevelDefinition): LevelRow {
    const { gameId, levelId, order, version, topology, section } = receiveValueOf(level);
    return {
      gameId: receiveValueOf(gameId),
      levelId: receiveValueOf(levelId),
      order: receiveValueOf(order),
      version: receiveValueOf(version),
      topology: receiveValueOf(topology),
      section: receiveJsonOf(section),
    };
  },
};

// The first broken value stops the restore, in the order of the format.
// The mapper gives the Result to the caller, which builds the state of
// StoredLevel through the factories of the domain (#293).
export function restoredLevel(
  row: LevelRow,
  validators: LevelValidators,
): Result<LevelDefinition, StoredLevelProblem> {
  const gameId = GameId.of(row.gameId);
  if (!gameId.ok) return gameId;
  const levelId = LevelId.of(row.levelId);
  if (!levelId.ok) return levelId;
  const order = LevelOrder.of(row.order);
  if (!order.ok) return order;
  const version = LevelVersion.of(row.version);
  if (!version.ok) return version;
  const topology = TopologyId.of(row.topology);
  if (!topology.ok) return topology;
  return validators.check(
    gameId.value,
    levelId.value,
    order.value,
    version.value,
    topology.value,
    row.section,
  );
}
