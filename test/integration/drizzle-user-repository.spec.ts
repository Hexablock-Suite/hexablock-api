import { DrizzleUserRepository } from '../../src/adapters/persistence/drizzle-user-repository.js';
import { users } from '../../src/adapters/persistence/schema.js';
import { RegisterUseCase } from '../../src/application/auth/register.use-case.js';
import { PasswordHash } from '../../src/domain/user/password-hash.js';
import { User } from '../../src/domain/user/user.js';
import { UserId } from '../../src/domain/shared/user-id.js';
import { Username } from '../../src/domain/shared/username.js';
import { PrefixPasswordHasher } from '../support/auth/fakes.js';
import { registerRequest } from '../support/auth/requests.js';
import { createTestDatabase, type TestDatabase } from '../support/test-database.js';
import { valueOf } from '../support/result.js';

const ADA_ID = '6f1c1d0e-2b7a-4c55-9a51-0d6c7a1e8f01';
const OTHER_ID = '0b9e7f4a-5c3d-4e2b-8a1f-9c8d7e6f5a40';

function userNamed(id: string, name: string, hash: string): User {
  const username = Username.create(name);
  if (!username.ok) {
    throw new Error(`invalid test username ${name}`);
  }
  return User.register(valueOf(UserId.from(id)), username.value, valueOf(PasswordHash.from(hash)));
}

// One PGlite database for the whole file. A new PGlite costs about one
// second to start, so a test that starts its own database pays that second
// each time. Each test starts with an empty users table instead: the
// repository reads and writes no other table.
let database: TestDatabase;
let repository: DrizzleUserRepository;

beforeAll(async () => {
  database = await createTestDatabase();
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await database.db.delete(users);
  repository = new DrizzleUserRepository(database.db);
});

// API-FR-01: sign-up with its real repository on PGlite (R-database-harness).
describe('RegisterUseCase with DrizzleUserRepository', () => {
  it.each(['ada', 'Ada'])(
    'should_fail_with_username_taken_when_registration_loses_the_race',
    async (name) => {
      await repository.add(userNamed(ADA_ID, 'ada', 'scrypt$hash'));
      // The lookup misses, as when two sign-ups run at the same time.
      vi.spyOn(repository, 'isUsernameTaken').mockResolvedValue(false);
      const register = new RegisterUseCase(repository, new PrefixPasswordHasher(), {
        next: () => valueOf(UserId.from(OTHER_ID)),
      });

      const result = await register.execute(registerRequest(name, 'other password'));

      expect(result).toEqual({ ok: false, error: { kind: 'username-taken' } });
      const rows = await database.db.select().from(users);
      expect(rows).toEqual([
        { id: ADA_ID, username: 'ada', usernameKey: 'ada', passwordHash: 'scrypt$hash' },
      ]);
    },
  );
});
