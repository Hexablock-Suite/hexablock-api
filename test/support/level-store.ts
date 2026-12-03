import type { LevelRow } from '../../src/adapters/persistence/level-row.mapper.js';
import { receiveJsonOf } from '../../src/adapters/received.js';
import type { LevelRepository } from '../../src/application/ports/level-repository.js';
import type { LevelDefinition } from '../../src/domain/level/level-definition.js';
import { GameId } from '../../src/domain/shared/game-id.js';
import { LevelId } from '../../src/domain/shared/level-id.js';
import { ok, type Result } from '../../src/domain/shared/result.js';
import { checkedLevel, type LevelJson } from './level-format.js';
import { valueOf } from './result.js';

// The steps of a test that stores levels through a LevelRepository.

// Stores a level of the format through the port: the change ignores the
// stored level and returns the given one.
export function storeLevel(
  repository: LevelRepository,
  json: LevelJson,
): Promise<Result<LevelDefinition, unknown>> {
  const level = checkedLevel(json);
  return repository.update(valueOf(GameId.of(json.gameId)), valueOf(LevelId.of(json.levelId)), () =>
    ok(level),
  );
}

// The JSON of each valid level that list() gives, in its order.
export async function listedJson(repository: LevelRepository): Promise<unknown[]> {
  return (await repository.list()).levels.map((level) => receiveJsonOf(level));
}

// The levels row of a level of the format, with a Fit section that breaks
// its rule (#147). It is the row of the e2e test of GET /levels.
export function brokenRow(json: LevelJson, version = json.version): LevelRow {
  const { gameId, levelId, order, topology } = json;
  return { gameId, levelId, order, version, topology, section: { figure: [] } };
}
