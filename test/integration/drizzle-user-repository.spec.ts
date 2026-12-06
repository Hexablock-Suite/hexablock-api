import { RegisterStoreTestApi } from '../support/testing-api/register-store.test-api.js';

const ADA_ID = '6f1c1d0e-2b7a-4c55-9a51-0d6c7a1e8f01';

// API-FR-01: sign-up with its real repository on PGlite (R-database-harness).
describe('RegisterUseCase with DrizzleUserRepository', () => {
  let store: RegisterStoreTestApi;

  beforeAll(async () => {
    store = await new RegisterStoreTestApi().openTheStore();
  });

  afterAll(async () => {
    await store.closeTheStore();
  });

  beforeEach(async () => {
    await store.emptyTheStore();
  });

  // When two sign-ups race, the lookup of the loser misses the name. The
  // store refuses the second account, and the use case answers username-taken.
  it.each(['ada', 'Ada'])(
    'should_fail_with_username_taken_when_registration_loses_the_race',
    async (name) => {
      await store.givenAStoredAccount('ada', 'scrypt$hash');
      store.givenTheLookupMissesTheStoredNames();

      await store.whenRegisteringLosingTheRace(name, 'other password');

      store.thenTheRegistrationFailsWithUsernameTaken();
      store.thenTheStoreHoldsTheAccountOf(ADA_ID, 'ada', 'scrypt$hash');
    },
  );
});
