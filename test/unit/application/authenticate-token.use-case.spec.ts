import { UserMother } from '../../support/object-mother/user-mother.js';
import { AuthenticateTokenTestApi } from '../../support/testing-api/authenticate-token.test-api.js';

describe('AuthenticateTokenUseCase', () => {
  let authenticate: AuthenticateTokenTestApi;

  // The store holds one user: user 1, ada.
  beforeEach(() => {
    authenticate = new AuthenticateTokenTestApi().givenAStoredUser(UserMother.ada());
  });

  it('should_return_user_id_when_token_is_valid_and_its_user_is_stored', async () => {
    await authenticate.whenAuthenticatingTheTokenOfUser(1);

    authenticate.thenTheTokenNamesUser(1);
  });

  it('should_fail_with_invalid_token_when_token_issuer_rejects_token', async () => {
    await authenticate.whenAuthenticating('forged-token');

    authenticate.thenTheTokenIsInvalid();
  });

  // A valid token whose user has no stored row gets the same problem as a
  // forged one, so the answer does not tell which check failed (#137).
  it('should_fail_with_invalid_token_when_the_user_of_a_valid_token_is_not_stored', async () => {
    await authenticate.whenAuthenticatingTheTokenOfUser(2);

    authenticate.thenTheTokenIsInvalid();
  });
});

// SES-02: the token issuer of the app refuses a token that it did not sign:
// one signed with another secret, and one with the algorithm "none". The
// other cases of the rule use a double of the token issuer (#359).
describe('AuthenticateTokenUseCase with the token issuer of the app (SES-02)', () => {
  let authenticate: AuthenticateTokenTestApi;

  // The store holds one user: user 1, ada.
  beforeEach(() => {
    authenticate = new AuthenticateTokenTestApi()
      .givenAStoredUser(UserMother.ada())
      .givenTheTokenIssuerOfTheApp();
  });

  it('should_fail_with_invalid_token_when_the_token_is_signed_with_another_secret', async () => {
    await authenticate.whenAuthenticatingATokenOfTheStoredUserSignedWithAnotherSecret();

    authenticate.thenTheTokenIsInvalid();
  });

  it('should_fail_with_invalid_token_when_the_token_has_the_algorithm_none', async () => {
    await authenticate.whenAuthenticatingAnUnsignedTokenOfUser(1);

    authenticate.thenTheTokenIsInvalid();
  });
});

// SES-04: a session token lasts 24 hours, and no route refreshes it
// (API-FR-01, #170). These cases run the token issuer of the app, so the
// lifetime that its configuration sets is the one under test.
describe('AuthenticateTokenUseCase with the token issuer of the app (SES-04)', () => {
  const TWENTY_FOUR_HOURS_IN_SECONDS = 24 * 60 * 60;
  let authenticate: AuthenticateTokenTestApi;

  // The store holds one user: user 1, ada.
  beforeEach(() => {
    authenticate = new AuthenticateTokenTestApi()
      .givenAStoredUser(UserMother.ada())
      .givenTheTokenIssuerOfTheApp();
  });

  it('should_name_the_user_when_the_token_is_younger_than_24_hours', async () => {
    await authenticate.whenAuthenticatingATokenOfTheStoredUserAged(
      TWENTY_FOUR_HOURS_IN_SECONDS - 1,
    );

    authenticate.thenTheTokenNamesUser(1);
  });

  it('should_fail_with_invalid_token_when_the_token_is_older_than_24_hours', async () => {
    await authenticate.whenAuthenticatingATokenOfTheStoredUserAged(
      TWENTY_FOUR_HOURS_IN_SECONDS + 1,
    );

    authenticate.thenTheTokenIsInvalid();
  });
});
