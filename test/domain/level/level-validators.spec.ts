import { LevelValidatorsTestApi } from '../../support/testing-api/level-validators.test-api.js';
import { LevelMother } from '../../support/object-mother/level-mother.js';

// LevelValidators is a domain service: check() picks the LevelValidator of the
// game of a level. Its when steps are async and return the Testing API, as
// the when steps of the use cases do (#254).
describe('LevelValidators', () => {
  let validators: LevelValidatorsTestApi;

  beforeEach(() => {
    validators = new LevelValidatorsTestApi();
  });

  // The LevelValidator of the game reads the section and builds the level. The
  // composition root registers Fit for hexa-fit and Sort for hexa-sort, so
  // the Fit LevelValidator of the level serves it.
  it('should_build_the_level_with_the_validator_of_its_game_when_the_game_has_level_files', async () => {
    validators.givenAFitLevelValidatorFor('hexa-fit').givenASortLevelValidatorFor('hexa-sort');

    await validators.whenCheckingALevelOf('hexa-fit', LevelMother.fitParts().section);

    validators.thenTheCheckSucceeds();
  });

  // A Map compares object keys by reference, so a GameId built again would
  // find nothing. The registry compares with GameId.equals().
  it('should_find_one_validator_when_the_same_game_id_is_built_twice', async () => {
    validators.givenAFitLevelValidatorFor('hexa-fit');

    await validators.whenCheckingALevelOf('hexa-fit', LevelMother.fitParts().section);

    validators.thenTheCheckSucceeds();
  });

  // Lines and Merge have no level files (API-FR-04). The section stays as it
  // arrives: no LevelValidator reads it, so the answer names the missing files.
  it('should_fail_with_a_level_problem_when_no_validator_serves_the_game', async () => {
    validators.givenAFitLevelValidatorFor('hexa-fit');

    await validators.whenCheckingALevelOf('hexa-lines', LevelMother.fitParts().section);

    validators.thenTheCheckFailsWith('game-without-levels');
  });

  // The check answers the problem that the LevelValidator of the game returns for
  // the section as it arrives. The raw section below is no object with the
  // four fields, so the Fit LevelValidator rejects it with its own problem.
  it('should_return_the_problem_of_the_section_when_the_validator_rejects_the_section', async () => {
    validators.givenAFitLevelValidatorFor('hexa-fit');

    await validators.whenCheckingALevelOf('hexa-fit', { any: 'section' });

    validators.thenTheCheckFailsWith('invalid-section');
  });

  // FitLevelValidator (#79) picks the Fit section, and SortLevelValidator
  // (#78) picks the Sort section. The composition root registers both.
  it('should_build_the_fit_example_when_the_fit_validator_picks_its_section', async () => {
    validators.givenTheFitAndTheSortLevelValidators();

    await validators.whenCheckingTheExampleOf('hexa-fit');

    validators.thenTheCheckSucceeds();
  });

  it('should_build_the_sort_example_when_the_sort_validator_picks_its_section', async () => {
    validators.givenTheFitAndTheSortLevelValidators();

    await validators.whenCheckingTheExampleOf('hexa-sort');

    validators.thenTheCheckSucceeds();
  });

  // Two LevelValidators for one game are a defect of the composition root, not a
  // datum of a level, so the factory throws.
  it('should_throw_when_two_entries_name_one_game', async () => {
    validators.givenAFitLevelValidatorFor('hexa-fit').givenAFitLevelValidatorFor('hexa-fit');

    await validators.whenBuildingTheRegistry();

    validators.thenTheRegistryIsRefusedWith(
      new RangeError('LevelValidators takes one factory per gameId.'),
    );
  });
});
