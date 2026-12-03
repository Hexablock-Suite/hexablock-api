import { levels } from '../../src/adapters/persistence/schema.js';
import { levelJson } from '../support/level-format.js';
import { createTestDatabase, type TestDatabase } from '../support/test-database.js';
import { GetLevelsDatabaseTestApi } from '../support/testing-api/get-levels-database.test-api.js';

// The read of API-FR-04 over the real level store (#322). The read restores
// each stored row with the factories that the update runs. A row whose common
// part breaks a rule is an unavailable level with the code of that rule, and
// the other levels stay listed (#147). Each row here keeps the section of
// the format example, so only the changed value breaks a rule.
// One PGlite database for the whole file: a new PGlite costs about one
// second. Each test starts with an empty levels table.
let database: TestDatabase;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.close();
});

describe('GetLevelsUseCase over the level store (API-FR-04)', () => {
  let getLevels: GetLevelsDatabaseTestApi;

  beforeEach(async () => {
    await database.db.delete(levels);
    getLevels = new GetLevelsDatabaseTestApi(() => database.db);
  });

  // LVL-03: the order of a level is an integer of 1 or more.
  it('should_name_the_row_unavailable_with_invalid_order_when_its_stored_order_is_zero', async () => {
    getLevels
      .givenAStoredRowOf(levelJson('hexa-fit'), { order: 0 })
      .givenTheStoredLevels([levelJson('hexa-sort')]);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheLevelsAre([levelJson('hexa-sort')]);
    getLevels.thenTheUnavailableLevelsAre([
      { gameId: 'hexa-fit', levelId: 'fit-01', reason: 'invalid-order' },
    ]);
  });

  // LVL-04: the version of a level is an integer of 1 or more.
  it('should_name_the_row_unavailable_with_invalid_version_when_its_stored_version_is_zero', async () => {
    getLevels
      .givenAStoredRowOf(levelJson('hexa-fit'), { version: 0 })
      .givenTheStoredLevels([levelJson('hexa-sort')]);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheLevelsAre([levelJson('hexa-sort')]);
    getLevels.thenTheUnavailableLevelsAre([
      { gameId: 'hexa-fit', levelId: 'fit-01', reason: 'invalid-version' },
    ]);
  });

  // LVL-05: the topology of a level is a lowercase slug. A capital letter
  // breaks the slug, so the read never asks the strategy of the game.
  it('should_name_the_row_unavailable_with_invalid_topology_when_its_stored_topology_is_not_a_slug', async () => {
    getLevels
      .givenAStoredRowOf(levelJson('hexa-fit'), { topology: 'Hex' })
      .givenTheStoredLevels([levelJson('hexa-sort')]);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheLevelsAre([levelJson('hexa-sort')]);
    getLevels.thenTheUnavailableLevelsAre([
      { gameId: 'hexa-fit', levelId: 'fit-01', reason: 'invalid-topology' },
    ]);
  });
});
