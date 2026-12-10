import {
  type ProtectedOperation,
  REFUSED_VALUE,
  SessionAspectTestApi,
} from '../../support/testing-api/session-aspect.test-api.js';

const PROTECTED_OPERATIONS: ProtectedOperation[] = [
  'SyncProgress',
  'GetProgress',
  'GetGlobalLeaderboard',
  'GetLevelLeaderboard',
  'UpdateLevels',
  'GetCurrentUser',
];

// #331: SessionAspect checks the active session of every protected operation
// before it looks at the input (statement §3.5). Then it builds the request
// of the wrapped use case.
describe('SessionAspect', () => {
  let session: SessionAspectTestApi;

  beforeEach(() => {
    session = new SessionAspectTestApi();
  });

  // SES-06: a protected operation needs an active session.
  it('should_run_the_use_case_when_the_token_names_a_stored_user', async () => {
    session.givenTheStoredAccounts(1);

    await session.whenCalling('SyncProgress', { user: 1 });

    session.thenTheCallSucceeds();
  });

  it.each(PROTECTED_OPERATIONS)(
    'should_fail_with_missing_token_without_running_the_use_case_when_the_call_has_no_token',
    async (operation) => {
      session.givenTheStoredAccounts(1).givenTheLevelEditors([1]);

      await session.whenCalling(operation, 'no-token');

      session.thenTheCallFailsWithMissingToken();
      session.thenTheUseCaseDidNotRun();
    },
  );

  it.each(PROTECTED_OPERATIONS)(
    'should_fail_with_invalid_token_without_running_the_use_case_when_the_token_is_not_valid',
    async (operation) => {
      session.givenTheStoredAccounts(1).givenTheLevelEditors([1]);

      await session.whenCalling(operation, 'not-valid-token');

      session.thenTheCallFailsWithInvalidToken();
      session.thenTheUseCaseDidNotRun();
    },
  );

  // The session comes before the input, so a call with no session learns
  // nothing about its input.
  it('should_fail_with_missing_token_when_the_call_has_no_token_and_its_input_is_refused', async () => {
    await session.whenCalling('SyncProgress', 'no-token', 'refused-input');

    session.thenTheCallFailsWithMissingToken();
    session.thenTheUseCaseDidNotRun();
  });

  it('should_fail_with_invalid_token_when_the_token_is_not_valid_and_the_input_is_refused', async () => {
    await session.whenCalling('SyncProgress', 'not-valid-token', 'refused-input');

    session.thenTheCallFailsWithInvalidToken();
    session.thenTheUseCaseDidNotRun();
  });

  it('should_fail_with_the_input_failure_without_running_the_use_case_when_the_token_is_valid_and_the_input_is_refused', async () => {
    session.givenTheStoredAccounts(1);

    await session.whenCalling('SyncProgress', { user: 1 }, 'refused-input');

    session.thenTheCallFailsWithTheInputFailure();
    session.thenTheUseCaseDidNotRun();
  });

  // The log is outside the session check, so it sees each rejected call.
  it('should_log_the_call_that_the_session_refuses_when_the_logging_aspect_wraps_the_session_aspect', async () => {
    await session.whenCallingThroughTheLoggingAspect('UpdateLevels', 'no-token');

    session.thenTheLogEntriesAre([
      { useCase: 'UpdateLevels', outcome: 'failure', kind: 'missing-token', elapsedMs: 0 },
    ]);
  });

  // AuthenticateToken writes its own entry for a token that it refuses.
  it('should_log_the_call_that_the_token_check_refuses_when_the_logging_aspect_wraps_the_session_aspect', async () => {
    await session.whenCallingThroughTheLoggingAspect('UpdateLevels', 'not-valid-token');

    session.thenTheLogEntriesAre([
      { useCase: 'AuthenticateToken', outcome: 'failure', kind: 'invalid-token', elapsedMs: 0 },
      { useCase: 'UpdateLevels', outcome: 'failure', kind: 'invalid-token', elapsedMs: 0 },
    ]);
  });

  // LVL-49: the log keeps only the kind of a refused body.
  it('should_log_one_failure_with_only_the_kind_when_a_valid_session_brings_a_refused_input', async () => {
    session.givenTheStoredAccounts(1).givenTheLevelEditors([1]);

    await session.whenCallingThroughTheLoggingAspect('UpdateLevels', { user: 1 }, 'refused-input');

    session.thenTheLogEntriesAre([
      { useCase: 'AuthenticateToken', outcome: 'success', elapsedMs: 0 },
      { useCase: 'UpdateLevels', outcome: 'failure', kind: 'invalid-input', elapsedMs: 0 },
    ]);
    session.thenNoLogEntryHolds(REFUSED_VALUE);
  });

  // LVL-49: the list of level editors is not checked for a refused input.
  it('should_fail_with_the_input_failure_when_an_account_outside_the_editor_list_brings_a_refused_input', async () => {
    session.givenTheStoredAccounts(1, 2).givenTheLevelEditors([1]);

    await session.whenCalling('UpdateLevels', { user: 2 }, 'refused-input');

    session.thenTheCallFailsWithTheInputFailure();
    session.thenTheUseCaseDidNotRun();
  });

  // PRG-04: the user comes from the session.
  it('should_store_the_progress_of_the_session_user_when_a_sync_runs', async () => {
    session.givenTheStoredAccounts(1, 2);

    await session.whenUserSyncsAScore(2, 120);

    session.thenTheCallSucceeds();
    session.thenTheStoredHighScoreOfUserIs(2, 120);
    session.thenNoProgressIsStoredForUser(1);
  });

  it('should_store_the_progress_of_the_session_user_when_the_input_names_another_user', async () => {
    session.givenTheStoredAccounts(1, 2);

    await session.whenUserSyncsAScore(1, 120, { inputNamesUser: 2 });

    session.thenTheCallSucceeds();
    session.thenTheStoredHighScoreOfUserIs(1, 120);
    session.thenNoProgressIsStoredForUser(2);
  });

  // #471: GET /v1/auth/me passes through SessionAspect too (SES-06).
  it('should_give_the_session_user_when_the_current_user_is_asked_with_a_valid_token', async () => {
    session.givenTheStoredAccounts(1, 2);

    await session.whenCalling('GetCurrentUser', { user: 2 });

    session.thenTheAnswerIsTheUserIdOf(2);
  });

  it('should_give_the_progress_of_the_session_user_when_two_users_have_progress', async () => {
    session
      .givenTheStoredAccounts(1, 2)
      .givenAStoredScore(1, 'hexa-lines', 120)
      .givenAStoredScore(2, 'hexa-lines', 80);

    await session.whenUserGetsTheProgressOf(2, 'hexa-lines');

    session.thenTheAnswerIsTheProgressOfUser(2, 'hexa-lines', 80);
  });
});
