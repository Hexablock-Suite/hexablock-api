import { AuthEndpointTestApi } from './support/testing-api/http/auth-endpoint.test-api.js';
import { LevelEndpointTestApi } from './support/testing-api/http/level-endpoint.test-api.js';
import { ProgressEndpointTestApi } from './support/testing-api/http/progress-endpoint.test-api.js';

// API-FR-01: a protected endpoint answers 200 with a valid token and 401
// without one. API-FR-06: the 401 has the shared ErrorDto body. The other
// cases pin the HTTP border: a value with no text gives no 500. The aspect
// tests hold the other rules of the session.
const NO_TOKEN = 'Missing bearer token';
// A sync body whose stars value names toString, so String() throws on it.
const VALUE_WITH_NO_TEXT = {
  gameId: 'hexa-fit',
  results: [{ levelId: 'fit-01', stars: { toString: 1 }, moves: 1, elapsedMs: 1 }],
};
// A level body whose gameId holds a list nested 20000 deep, about 40 kB. The
// list is in an object with a numeric key, so JSON.stringify() overflows the
// stack on it. The test sends the JSON text, because the HTTP client of the
// test cannot write that value either.
const DEEP_GAME_ID_LEVELS = `{"levels":[{"gameId":{"0":0,"a":${'['.repeat(20_000)}${']'.repeat(20_000)}}}]}`;

// Each case uses the Testing API of the route that it calls.
describe('session token check (API-FR-01, API-FR-06)', () => {
  let auth: AuthEndpointTestApi;
  let progress: ProgressEndpointTestApi;
  let levels: LevelEndpointTestApi;

  beforeEach(() => {
    auth = new AuthEndpointTestApi();
    progress = new ProgressEndpointTestApi();
    levels = new LevelEndpointTestApi();
  });

  it('should_return_signed_in_user_when_token_from_login_is_sent', async () => {
    auth.givenASignedInPlayer('ada');

    await auth.whenAskingForTheCurrentUser('ada');

    auth.thenTheAnswerIsTheUserIdOf('ada');
  });

  // RFC 7235 section 2.1: the scheme has any letter case, and one or more
  // spaces come before the token (SES-14).
  it.each([
    ['two spaces before the token', 'Bearer  '],
    ['the scheme in lower case', 'bearer '],
  ])(
    'should_return_signed_in_user_when_the_bearer_header_has_another_valid_form: %s',
    async (_form, scheme) => {
      auth.givenASignedInPlayer('ada');

      await auth.whenAskingForTheCurrentUser('ada', scheme);

      auth.thenTheAnswerIsTheUserIdOf('ada');
    },
  );

  it('should_return_unauthorized_error_body_when_token_is_missing', async () => {
    await auth.whenAskingForTheCurrentUserWithNoToken();

    auth.thenTheAnswerIsUnauthorized(NO_TOKEN);
  });

  // The mapper reads the input before the session check (#331). So it must
  // throw on no value: a call with no token still gets the 401.
  it('should_return_unauthorized_error_body_when_a_call_with_no_token_brings_a_value_with_no_text', async () => {
    await progress.whenSyncingWithNoToken(VALUE_WITH_NO_TEXT);

    progress.thenTheAnswerIsUnauthorized(NO_TOKEN);
  });

  it('should_return_bad_request_error_body_and_store_nothing_when_a_signed_in_sync_brings_a_value_with_no_text', async () => {
    progress.givenASignedInPlayer('ada');

    await progress.whenSyncing('ada', VALUE_WITH_NO_TEXT);

    progress.thenTheAnswerIsBadRequest(
      'stars must be a non-negative integer of at most 2147483647, got a value with no text.',
    );
    progress.thenNoProgressIsStored();
  });

  it('should_return_unauthorized_error_body_when_a_level_update_with_no_token_brings_a_game_id_too_deep_for_text', async () => {
    await levels.whenUpdatingTheLevelsWithNoToken(DEEP_GAME_ID_LEVELS);

    levels.thenTheAnswerIsUnauthorized(NO_TOKEN);
  });

  it('should_return_bad_request_error_body_and_store_nothing_when_a_level_editor_update_brings_a_game_id_too_deep_for_text', async () => {
    levels.givenASignedInLevelEditor('ada');

    await levels.whenUpdatingTheLevels('ada', DEEP_GAME_ID_LEVELS);

    levels.thenTheAnswerIsBadRequest(
      'levels[0]: gameId must be a lowercase slug of 1 to 64 characters, got a value with no text.',
    );
    levels.thenTheStoredLevelsAre([]);
  });
});
