import { LoginStoreTestApi } from '../support/testing-api/login-store.test-api.js';

const ADA_ID = '6f1c1d0e-2b7a-4c55-9a51-0d6c7a1e8f01';

// ACC-17: a stored account that breaks a value rule is a server fault, and
// the row stays as it is (decision 11). The use case reads the account
// through the real repository, so the store shows the fault and the row.
describe('LoginUseCase on the real store (API-FR-01, decision 11)', () => {
  let login: LoginStoreTestApi;

  beforeAll(async () => {
    login = await new LoginStoreTestApi().openTheStore();
  });

  afterAll(async () => {
    await login.closeTheStore();
  });

  // The name holds a space, which the rule of Username refuses, and its key
  // is the key of the typed name, so the lookup finds the row.
  it('should_reject_the_sign_in_and_keep_the_row_when_the_stored_username_breaks_its_rule', async () => {
    const row = {
      id: ADA_ID,
      username: 'ada lovelace',
      usernameKey: 'ada',
      passwordHash: 'hashed:correct horse',
    };
    await login.givenTheStoredAccountRow(row);

    await login.whenSigningIn('ada', 'correct horse');

    login.thenTheSignInRejectsWith(`The users row ${ADA_ID} holds an invalid username.`);
    login.thenTheStoreStillHolds(row);
  });
});
