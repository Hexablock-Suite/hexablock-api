import { AuthEndpointTestApi } from './support/testing-api/http/auth-endpoint.test-api.js';

// API-FR-01 and statement §3.6: the happy path of sign-up and of sign-in with
// JWT, and the border rules of a sign-up value. The use case tests hold the
// account rules.
const PASSWORD = 'correct horse battery';
const USERNAME_RULE =
  'username must have 3 to 32 characters: letters, digits, dots, hyphens or underscores';
const PASSWORD_RULE = 'password must have 8 to 128 characters';
// One code point, two UTF-16 units.
const EMOJI = '\u{1F600}';

describe('auth endpoints (API-FR-01)', () => {
  let auth: AuthEndpointTestApi;

  beforeEach(() => {
    auth = new AuthEndpointTestApi();
  });

  it('should_answer_created_with_no_body_when_user_registers', async () => {
    await auth.whenSigningUp('ada', PASSWORD);

    auth.thenTheAnswerIsCreatedWithNoBody();
  });

  it('should_store_one_account_with_the_username_when_user_registers', async () => {
    await auth.whenSigningUp('ada', PASSWORD);

    auth.thenTheStoredAccountsAre(['ada']);
  });

  it('should_store_password_hash_when_user_registers', async () => {
    await auth.whenSigningUp('ada', PASSWORD);

    auth.thenTheStoredHashOfTheAccountHolds('ada', /^scrypt\$/);
    auth.thenTheStoredHashOfTheAccountDoesNotHold('ada', PASSWORD);
  });

  it('should_store_a_hash_with_the_owasp_cost_when_user_registers', async () => {
    await auth.whenSigningUp('ada', PASSWORD);

    auth.thenTheStoredHashOfTheAccountHolds('ada', /^scrypt\$16384\$8\$5\$/);
  });

  // ACC-01 and ACC-02: AuthDtoMapper builds the Username, so a value that
  // breaks its rule stops at the border and no use case runs (#105). #100: the
  // lower case of a letter outside ASCII, such as İ or ẞ, can differ between
  // JavaScript and a database, so the rule rejects it.
  it.each(['ab', 'a'.repeat(33), '', 'ada lovelace', 'ada!', `ad${EMOJI}`, 'İlker', 'STRAẞE'])(
    'should_answer_bad_request_and_store_no_account_when_the_username_breaks_its_rule',
    async (username) => {
      await auth.whenSigningUp(username, PASSWORD);

      auth.thenTheAnswerIsBadRequest(USERNAME_RULE);
      auth.thenTheStoredAccountsAre([]);
    },
  );

  // ACC-03: the length counts code points, not UTF-16 units: four emoji are
  // eight UTF-16 units and four characters (#60).
  it.each(['', '1234567', 'x'.repeat(129), EMOJI.repeat(4), EMOJI.repeat(129)])(
    'should_answer_bad_request_and_store_no_account_when_the_password_has_fewer_than_8_or_more_than_128_characters',
    async (password) => {
      await auth.whenSigningUp('ada', password);

      auth.thenTheAnswerIsBadRequest(PASSWORD_RULE);
      auth.thenTheStoredAccountsAre([]);
    },
  );

  // The check reads the cost from the stored hash, so a hash of an older
  // version of the API still works (#368).
  it('should_return_jwt_when_the_stored_hash_keeps_the_old_cost_with_p_1', async () => {
    auth.givenAnAccountWithAHashOfTheOldCost('ada');

    await auth.whenSigningIn('ada');

    auth.thenTheAnswerHoldsOnlyASessionToken();
  });

  it('should_answer_unauthorized_when_the_password_is_wrong_and_the_stored_hash_keeps_the_old_cost_with_p_1', async () => {
    auth.givenAnAccountWithAHashOfTheOldCost('ada');

    await auth.whenSigningIn('ada', 'wrong horse');

    auth.thenTheAnswerIsUnauthorized('Invalid username or password');
  });

  it('should_return_jwt_for_user_when_credentials_are_valid', async () => {
    auth.givenAnAccount('ada');

    await auth.whenSigningIn('ada');

    auth.thenTheAnswerHoldsOnlyASessionToken();
    auth.thenTheSessionTokenNamesTheAccountOf('ada');
  });
});
