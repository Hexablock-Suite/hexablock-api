import { UserTestApi } from '../../support/testing-api/user.test-api.js';

const USER_1 = '00000000-0000-4000-8000-000000000001';
const USER_2 = '00000000-0000-4000-8000-000000000002';
const UPPER_CASE_ID = 'ABCDEF01-2345-4678-9ABC-DEF012345678';
const LOWER_CASE_ID = 'abcdef01-2345-4678-9abc-def012345678';

// The aggregate root User is tested through its Testing API: the Testing API
// builds the root and reads it through its delivery, so a case names neither
// a factory nor a value object (#503).
let user: UserTestApi;

beforeEach(() => {
  user = new UserTestApi();
});

describe('User identity', () => {
  it('should_be_the_same_user_when_the_ids_match_whatever_the_rest_holds', async () => {
    user.givenAUser({ id: USER_1, username: 'ada', hash: '$one' });

    await user.whenComparingWithAUser({ id: USER_1, username: 'grace', hash: '$two' });

    user.thenTheyAreTheSameUser();
  });

  it('should_not_be_the_same_user_when_the_ids_differ_and_the_rest_is_equal', async () => {
    user.givenAUser({ id: USER_1, username: 'ada', hash: '$one' });

    await user.whenComparingWithAUser({ id: USER_2, username: 'ada', hash: '$one' });

    user.thenTheyAreNotTheSameUser();
  });

  // UserId keeps the lower case form of its text (#64), so the letter case
  // of an id does not matter. Postgres gives a uuid in lower case, and a
  // listed level editor id can come in upper case (#145).
  it('should_be_the_same_user_when_the_id_texts_differ_only_in_letter_case', async () => {
    user.givenAUser({ id: UPPER_CASE_ID });

    await user.whenComparingWithAUser({ id: LOWER_CASE_ID });

    user.thenTheyAreTheSameUser();
  });
});

// #91: User is an aggregate root that hides its state. Only its factories
// build it. #96: it delivers its parts to a receiver of the border, as a
// value object delivers its datum (decision 15). #255: the border receives
// the value of each part from the delivery of the root.
describe('User delivery', () => {
  it('should_give_the_border_the_id_in_lower_case_when_the_id_text_is_in_upper_case', async () => {
    user.givenAUser({ id: UPPER_CASE_ID });

    await user.whenTheBorderReceivesTheDelivery();

    user.thenTheBorderReceivesTheId(LOWER_CASE_ID);
  });

  it('should_give_the_border_the_username_as_typed_when_the_username_has_a_capital_letter', async () => {
    user.givenAUser({ username: 'Ada' });

    await user.whenTheBorderReceivesTheDelivery();

    user.thenTheBorderReceivesTheUsername('Ada');
  });

  // The repository finds a user by the key of the name (#73).
  it('should_give_the_border_the_username_key_in_lower_case_when_the_username_has_a_capital_letter', async () => {
    user.givenAUser({ username: 'Ada' });

    await user.whenTheBorderReceivesTheDelivery();

    user.thenTheBorderReceivesTheUsernameKey('ada');
  });

  it('should_give_the_border_the_text_of_the_hash_when_the_user_delivers_its_parts', async () => {
    user.givenAUser({ hash: 'scrypt$salt$hashbytes' });

    await user.whenTheBorderReceivesTheDelivery();

    user.thenTheBorderReceivesTheHash('scrypt$salt$hashbytes');
  });

  it('should_give_an_equal_user_with_the_same_data_when_restored_from_the_values_that_it_delivered', async () => {
    user.givenAUser({ id: USER_1, username: 'Ada', hash: '$one' });

    await user.whenRestoringFromTheDeliveredParts();

    user.thenTheRestoredUserIsTheSameUser();
    user.thenTheRestoredUserDeliversTheSameValues();
  });
});

// #138: a logger or an error body writes an object with JSON.stringify().
// The user holds a PasswordHash, which keeps its text in an ECMAScript
// private field, so JSON shows no hash.
describe('User serialization', () => {
  it('should_show_no_hash_text_when_json_receives_the_user', async () => {
    user.givenAUser({ hash: 'scrypt$salt$hashbytes' });

    await user.whenJsonWritesTheUser();

    user.thenJsonDoesNotShowTheHash('scrypt$salt$hashbytes');
  });
});

// #91: the user checks a typed password, so no caller reads its hash.
// #98: the typed text is a PasswordAttempt, not a string.
describe('User password check', () => {
  beforeEach(() => {
    user.givenAUser({ username: 'ada', hash: '$one' });
  });

  it('should_match_the_password_when_the_verifier_accepts_the_typed_password', async () => {
    user.givenTheVerifierAnswers(true);

    await user.whenCheckingTheTypedPassword('correct horse');

    user.thenThePasswordMatches();
  });

  it('should_not_match_the_password_when_the_verifier_rejects_the_typed_password', async () => {
    user.givenTheVerifierAnswers(false);

    await user.whenCheckingTheTypedPassword('correct horse');

    user.thenThePasswordDoesNotMatch();
  });

  it('should_pass_the_attempt_and_its_own_hash_to_the_verifier_when_a_typed_password_is_checked', async () => {
    user.givenTheVerifierAnswers(true);

    await user.whenCheckingTheTypedPassword('short');

    user.thenTheVerifierGotTheAttemptAndTheHashOfTheUser();
  });

  it('should_reject_with_the_failure_of_the_verifier_when_the_check_fails', async () => {
    const failure = new Error('hasher is down');
    user.givenTheVerifierFailsWith(failure);

    await user.whenCheckingTheTypedPassword('correct horse');

    user.thenTheCheckRejectsWith(failure);
  });
});
