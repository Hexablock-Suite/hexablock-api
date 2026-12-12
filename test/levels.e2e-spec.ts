import { levelJson } from './support/level-format.js';
import { a5FailingFitJson } from './support/level-update.js';
import { LevelEndpointTestApi } from './support/testing-api/http/level-endpoint.test-api.js';

// API-FR-04: read and update the level definitions of Fit and Sort. The read
// needs no session. The update needs one, which SessionAspect checks, and
// AuthorizationAspect lets only a level editor reach UpdateLevels (Q4, #145,
// #180, #331): an idempotent batch that answers 204. API-FR-06: every error has the
// shared ErrorDto body.
describe('level endpoints (API-FR-04, API-FR-06)', () => {
  let levels: LevelEndpointTestApi;

  // ada is the only level editor of each case.
  beforeEach(() => {
    levels = new LevelEndpointTestApi().givenASignedInLevelEditor('ada');
  });

  // #145: an account outside the list gets 403, and the API saves nothing.
  it('should_answer_forbidden_and_keep_the_stored_levels_when_the_account_is_not_a_level_editor', async () => {
    levels
      .givenASignedInPlayer('eve')
      .givenAnUpdateOfTheLevels('ada', [levelJson('hexa-fit', 'fit-01', 1)]);

    await levels.whenUpdatingTheLevels('eve', {
      levels: [levelJson('hexa-fit', 'fit-01', 2), levelJson('hexa-sort')],
    });

    levels.thenTheAnswerIsForbidden('This account may not update levels');
    levels.thenTheStoredLevelsAre([levelJson('hexa-fit', 'fit-01', 1)]);
  });

  // #180, option A of 2026-11-28: LevelDtoMapper checks the body, and
  // SessionAspect gives its failure before AuthorizationAspect runs (#331). So
  // an account outside the list gets the 400 of the mapper for a malformed body.
  // The format and its bounds are public in docs/level-format.md and OpenAPI.
  it.each([
    [{ levels: 'fit-01' }, 'levels must be an array of objects'],
    [
      { levels: [{ ...levelJson('hexa-fit'), levelId: 'x'.repeat(65) }] },
      'levels[0]: levelId must be a non-blank string of 1 to 64 characters with no control character.',
    ],
  ])(
    'should_answer_bad_request_with_the_problem_of_the_mapper_and_save_nothing_when_the_account_is_not_a_level_editor_and_the_body_is_malformed',
    async (body, problem) => {
      levels.givenASignedInPlayer('eve');

      await levels.whenUpdatingTheLevels('eve', body);

      levels.thenTheAnswerIsBadRequest(problem);
      levels.thenTheStoredLevelsAre([]);
    },
  );

  it('should_answer_no_content_when_a_level_editor_updates_the_levels', async () => {
    await levels.whenUpdatingTheLevels('ada', {
      levels: [levelJson('hexa-sort'), levelJson('hexa-fit')],
    });

    levels.thenTheUpdateIsAcceptedWithNoBody();
  });

  // The check of #20: the read gives the levels of each gameId.
  it('should_read_the_levels_of_each_game_id_when_a_signed_in_client_updated_them', async () => {
    levels.givenAnUpdateOfTheLevels('ada', [levelJson('hexa-sort'), levelJson('hexa-fit')]);

    await levels.whenReadingTheLevels();

    levels.thenTheReadGivesTheLevels([levelJson('hexa-fit'), levelJson('hexa-sort')]);
  });

  // The update checks a batch in two steps. LevelDtoMapper first checks the
  // fields and the common values of every level. Only when every level
  // passes, UpdateLevelsUseCase checks the rules of each level, A5 included.
  // So a wrong field hides the A5 problem of another level, and no level is
  // saved.
  it('should_name_only_the_level_with_an_extra_field_and_save_nothing_when_another_level_of_the_batch_fails_a5', async () => {
    const extraField = { ...levelJson('hexa-fit', 'fit-02'), extra: true };

    await levels.whenUpdatingTheLevels('ada', {
      levels: [levelJson('hexa-sort'), extraField, a5FailingFitJson('fit-03')],
    });

    levels.thenTheAnswerIsBadRequest(
      'gameId "hexa-fit", levelId "fit-02": a level holds exactly the fields gameId, levelId, order, version, topology and section',
    );
    levels.thenTheStoredLevelsAre([]);
  });
});
