import { levelJson } from '../../support/level-format.js';
import { GetLevelsTestApi } from '../../support/testing-api/get-levels.test-api.js';

// The read of API-FR-04 (#81). It gives every valid stored level in the
// order of LevelRepository.list(): by gameId, then by levelId, compared as
// text. #147: it gives each stored row that breaks a rule apart. #219: the
// use case holds no logger. LoggingAspect logs one entry per broken row
// through unavailableLevelEntries().
describe('GetLevelsUseCase (API-FR-04)', () => {
  let getLevels: GetLevelsTestApi;

  beforeEach(() => {
    getLevels = new GetLevelsTestApi();
  });

  it('should_give_every_stored_level_by_game_and_level_id_when_levels_are_stored', async () => {
    const stored = [
      levelJson('hexa-sort'),
      levelJson('hexa-fit', 'fit-9'),
      levelJson('hexa-fit', 'fit-10', 2),
    ];
    getLevels.givenTheStoredLevels(stored);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheLevelsAre([stored[2], stored[1], stored[0]]);
    getLevels.thenTheUnavailableLevelsAre([]);
  });

  // SES-11: the read takes no request, so a call with no session gives the
  // stored levels.
  it('should_give_the_stored_levels_when_the_call_carries_no_session', async () => {
    getLevels.givenTheStoredLevels([levelJson('hexa-sort')]);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheLevelsAre([levelJson('hexa-sort')]);
  });

  it('should_give_no_level_when_no_level_is_stored', async () => {
    await getLevels.whenGettingTheLevels();

    getLevels.thenTheReadGives({ levels: [], unavailable: [] });
  });

  // A broken row does not hide the other levels. The read gives its key and
  // the code of its rule.
  it('should_give_the_valid_levels_and_each_broken_row_when_a_stored_row_breaks_a_rule', async () => {
    getLevels
      .givenABrokenRowOf(levelJson('hexa-fit'))
      .givenTheStoredLevels([levelJson('hexa-sort')]);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheLevelsAre([levelJson('hexa-sort')]);
    getLevels.thenTheUnavailableLevelsAre([
      { gameId: 'hexa-fit', levelId: 'fit-01', reason: 'invalid-figure' },
    ]);
  });

  // #193: the use case depends only on the LevelLister role of the level
  // repository. A double of list() alone serves it, and the read gives what
  // list() gives, unchanged.
  it('should_give_what_list_gives_when_the_level_store_plays_only_the_level_lister_role', async () => {
    const listed = {
      levels: [],
      unavailable: [{ gameId: 'hexa-fit', levelId: 'fit-01', reason: 'invalid-figure' }],
    } as const;
    getLevels.givenALevelListerThatGives(listed);

    await getLevels.whenGettingTheLevels();

    getLevels.thenTheReadGives(listed);
    getLevels.thenTheListerWasAskedOnce();
  });
});

// The read restores each stored row with the factories that the update runs.
// A row whose common part breaks a rule is an unavailable level with the code
// of that rule, and the other levels stay listed (#147). Each row here keeps
// the section of the format example, so only the changed value breaks a rule.
describe('GetLevelsUseCase and a stored row with a broken common part (API-FR-04)', () => {
  let getLevels: GetLevelsTestApi;

  beforeEach(() => {
    getLevels = new GetLevelsTestApi();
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
  // breaks the slug, so the read never asks the LevelValidator of the game.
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

// #219: LoggingAspect wraps GetLevels, as AppModule wires it. The aspect
// writes one unavailable-level entry per broken row, and then the success.
describe('GetLevels inside LoggingAspect (#147, #219)', () => {
  let getLevels: GetLevelsTestApi;

  beforeEach(() => {
    getLevels = new GetLevelsTestApi();
  });

  it('should_log_one_unavailable_level_entry_per_broken_row_and_then_success_when_logging_aspect_wraps_get_levels', async () => {
    getLevels
      .givenABrokenRowOf(levelJson('hexa-fit'))
      .givenABrokenRowOf(levelJson('hexa-fit', 'fit-02'))
      .givenTheStoredLevels([levelJson('hexa-sort')]);

    await getLevels.whenGettingTheLevelsThroughTheLoggingAspect();

    getLevels.thenTheUnavailableLevelsAre([
      { gameId: 'hexa-fit', levelId: 'fit-01', reason: 'invalid-figure' },
      { gameId: 'hexa-fit', levelId: 'fit-02', reason: 'invalid-figure' },
    ]);
    getLevels.thenTheLogEntriesAre([
      {
        useCase: 'GetLevels',
        outcome: 'unavailable-level',
        gameId: 'hexa-fit',
        levelId: 'fit-01',
        reason: 'invalid-figure',
      },
      {
        useCase: 'GetLevels',
        outcome: 'unavailable-level',
        gameId: 'hexa-fit',
        levelId: 'fit-02',
        reason: 'invalid-figure',
      },
      { useCase: 'GetLevels', outcome: 'success', elapsedMs: 0 },
    ]);
  });

  it('should_log_only_success_when_logging_aspect_wraps_get_levels_and_no_row_is_broken', async () => {
    getLevels.givenTheStoredLevels([levelJson('hexa-sort')]);

    await getLevels.whenGettingTheLevelsThroughTheLoggingAspect();

    getLevels.thenTheLogEntriesAre([{ useCase: 'GetLevels', outcome: 'success', elapsedMs: 0 }]);
  });

  // A log write that fails does not change the read.
  it('should_give_the_levels_when_the_logger_throws_and_logging_aspect_wraps_get_levels', async () => {
    getLevels.givenABrokenRowOf(levelJson('hexa-fit')).givenTheLoggerThrows();

    await getLevels.whenGettingTheLevelsThroughTheLoggingAspect();

    getLevels.thenTheReadGives({
      levels: [],
      unavailable: [{ gameId: 'hexa-fit', levelId: 'fit-01', reason: 'invalid-figure' }],
    });
  });
});
