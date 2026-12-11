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
  // layer writes the line of that rejected attempt. The port checks the
  // session through the AuthenticateToken chain, so the call adds one line of
  // that name.
  it('should_log_the_rejected_attempt_and_save_no_level_when_an_account_outside_the_list_calls_the_update_levels_port', async () => {
    app.givenAnEditorAccount().givenAnAccountOutsideTheEditorList();

    await app.whenTheAccountOutsideTheListUpdatesALevel();

    app.thenThePortIsTheLoggingAspect();
    app.thenTheAccountOutsideTheListWasRejected();
    app.thenNoLevelWasStoredAfterTheRejection();
    app.thenTheRejectionWasWarnedOnce();
    app.thenOnlyTheSessionCheckWasLogged();
  });

  // #180, #331: an editor passes the authorization and the session, and the
  // use case saves the level. The call adds the line of the session check
  // and the line of the update, and no warning line.
  it('should_log_the_update_and_save_the_level_when_an_editor_calls_the_update_levels_port', async () => {
    app.givenAnEditorAccount();

    await app.whenTheEditorUpdatesALevel();

    app.thenThePortIsTheLoggingAspect();
    app.thenTheEditorWasAccepted();
    app.thenNoLineWasWarned();
    app.thenTheSessionCheckAndTheUpdateWereLogged();
    app.thenTheLevelOfTheEditorIsStored();
  });
});
