import { levels } from '../../src/adapters/persistence/schema.js';
import { levelJson } from '../support/level-format.js';
import { createTestDatabase, type TestDatabase } from '../support/test-database.js';
import { GetLevelsDatabaseTestApi } from '../support/testing-api/get-levels-database.test-api.js';

// The read of API-FR-04 over the real level store (#322). The read restores
// each stored row with the factories that the update runs. A row whose common
// part breaks a rule is an unavailable level with the code of that rule, and
// the other levels stay listed (#147). Each row here keeps the section of
// the format example, so only the changed value breaks a rule. The read
// gives the levels by gameId and then by levelId, whatever the order of the
// writes (#324).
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

  // LVL-50: the read gives every level by gameId and then by levelId,
  // compared as text, so fit-10 comes before fit-9. The rows go in another
  // order, and the store keeps no record order.
  it('should_give_the_levels_by_game_id_and_level_id_when_they_were_stored_in_another_order', async () => {
    getLevels.givenTheStoredLevels([
      levelJson('hexa-sort'),
      levelJson('hexa-fit', 'fit-9'),
      levelJson('hexa-fit', 'fit-10'),
    ]);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheLevelsAre([
      levelJson('hexa-fit', 'fit-10'),
      levelJson('hexa-fit', 'fit-9'),
      levelJson('hexa-sort'),
    ]);
    getLevels.thenTheUnavailableLevelsAre([]);
  });

  // LVL-52: the read checks the values in the order of the level format.
  // The order comes before the topology, so the row gives invalid-order.
  it('should_give_the_code_of_the_first_broken_rule_when_a_stored_row_breaks_two_rules', async () => {
    getLevels
      .givenAStoredRowOf(levelJson('hexa-fit'), { order: 0, topology: 'Hex' })
      .givenTheStoredLevels([levelJson('hexa-sort')]);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheLevelsAre([levelJson('hexa-sort')]);
    getLevels.thenTheUnavailableLevelsAre([
      { gameId: 'hexa-fit', levelId: 'fit-01', reason: 'invalid-order' },
    ]);
  });

  // LVL-52: a levelId of spaces only is blank. The read gives the stored
  // text of the key and the code of its rule.
  it('should_give_invalid_level_id_when_a_stored_level_id_is_blank', async () => {
    getLevels
      .givenAStoredRowOf(levelJson('hexa-fit'), { levelId: '  ' })
      .givenTheStoredLevels([levelJson('hexa-sort')]);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheLevelsAre([levelJson('hexa-sort')]);
    getLevels.thenTheUnavailableLevelsAre([
      { gameId: 'hexa-fit', levelId: '  ', reason: 'invalid-level-id' },
    ]);
  });
});
