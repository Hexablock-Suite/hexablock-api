import { AppModuleTestApi } from '../support/testing-api/app-module.test-api.js';

// AppModule is the composition root: it builds the aspect chain of
// UPDATE_LEVELS.
describe('AppModule level update chain', () => {
  let app: AppModuleTestApi;

  beforeEach(() => {
    app = new AppModuleTestApi();
  });

  afterEach(async () => {
    await app.closeTheModule();
  });

  // #180, #331: UPDATE_LEVELS is LoggingAspect over SessionAspect over
  // AuthorizationAspect over UpdateLevelsUseCase. The authorization rejects an
  // account outside LEVEL_EDITOR_IDS before the use case saves, and the outer
  // layer writes the line of that rejected attempt. An editor passes both
  // layers, and the use case saves the level. The port checks the session
  // through the AuthenticateToken chain, so each call adds one line of that
  // name.
  it('should_log_the_rejected_attempt_and_save_only_the_level_of_the_editor_when_the_update_levels_port_is_called_by_an_account_outside_the_list_and_by_an_editor', async () => {
    app.givenAnEditorAccount().givenAnAccountOutsideTheEditorList();

    await app.whenTheAccountOutsideTheListUpdatesALevel();
    await app.whenTheEditorUpdatesALevel();

    app.thenThePortIsTheLoggingAspect();
    app.thenTheAccountOutsideTheListWasRejected();
    app.thenNoLevelWasStoredAfterTheRejection();
    app.thenTheRejectionWasWarnedOnce();
    app.thenTheEditorWasAccepted();
    app.thenTheLogLinesAreOfTheTwoCalls();
    app.thenOnlyTheLevelOfTheEditorIsStored();
  });
});
