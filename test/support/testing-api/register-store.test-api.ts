import { DrizzleUserRepository } from '../../../src/adapters/persistence/drizzle-user-repository.js';
import { users } from '../../../src/adapters/persistence/schema.js';
import {
  type RegisterProblem,
  RegisterUseCase,
} from '../../../src/application/auth/register.use-case.js';
import { UserId } from '../../../src/domain/shared/user-id.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { Username } from '../../../src/domain/shared/username.js';
import { PasswordHash } from '../../../src/domain/user/password-hash.js';
import { User } from '../../../src/domain/user/user.js';
import { PrefixPasswordHasher } from '../auth/fakes.js';
import { registerRequest } from '../auth/requests.js';
import { valueOf } from '../result.js';
import { createTestDatabase, type TestDatabase } from '../test-database.js';
import { Arrangements } from './arrangements.js';
import { WhenOutcome } from './when-outcome.js';

// The id of the stored account that the race loses against, and the id that
// the generator of the losing sign-up would give.
const ADA_ID = '6f1c1d0e-2b7a-4c55-9a51-0d6c7a1e8f01';
const OTHER_ID = '0b9e7f4a-5c3d-4e2b-8a1f-9c8d7e6f5a40';

// The raw row of the users table, as the store keeps it.
interface UserRow {
  readonly id: string;
  readonly username: string;
  readonly usernameKey: string;
  readonly passwordHash: string;
}

// Testing API of RegisterUseCase on the real store (API-FR-01,
// R-database-harness). It builds the use case with DrizzleUserRepository on
// an in-memory PGlite store, which a hook of the test opens and closes. The
// given steps queue the stored account and let the lookup miss every stored
// name, as when two sign-ups run at the same time. The when step runs the
// queue in order before it signs up, and a failed step fails that step. The
// then steps check the answer and the raw rows of the store. A then step
// fails when no when step ran.
export class RegisterStoreTestApi {
  private database: TestDatabase | undefined;
  private repository: DrizzleUserRepository | undefined;
  private rows: UserRow[] = [];
  private arrangements = new Arrangements();
  private readonly outcome = new WhenOutcome<Result<UserId, RegisterProblem>>();

  // Opens the store before the tests, in a hook: the boot of PGlite and its
  // migrations take seconds on a loaded machine.
  async openTheStore(): Promise<this> {
    this.database = await createTestDatabase();
    this.repository = new DrizzleUserRepository(this.database.db);
    return this;
  }

  async closeTheStore(): Promise<void> {
    await this.database?.close();
  }

  // Empties the users table, and builds the repository of the next test, so
  // no test inherits the doubles or the queue of the test before it.
  async emptyTheStore(): Promise<this> {
    const database = this.store();
    await database.db.delete(users);
    this.repository = new DrizzleUserRepository(database.db);
    this.arrangements = new Arrangements();
    return this;
  }

  // Queues the stored account. The when step seeds it through the
  // repository, as the winner of the race stored it.
  givenAStoredAccount(name: string, hash: string): this {
    this.arrangements.add(() => this.repositoryOf().add(userNamed(ADA_ID, name, hash)));
    return this;
  }

  // The lookup misses every stored name, as when two sign-ups run at the
  // same time. The add() of the store still refuses a taken name, as the
  // unique index does. The queue runs in the order of the calls. A case calls
  // this step after its account steps, so the seed goes through the real
  // lookup.
  givenTheLookupMissesTheStoredNames(): this {
    this.arrangements.add(() => {
      vi.spyOn(this.repositoryOf(), 'isUsernameTaken').mockResolvedValue(false);
    });
    return this;
  }

  // Signs up with the losing name of the race. The generator would give the
  // id of the second account.
  async whenRegisteringLosingTheRace(name: string, password: string): Promise<this> {
    const database = this.store();
    await this.arrangements.run();
    const register = new RegisterUseCase(this.repositoryOf(), new PrefixPasswordHasher(), {
      next: () => valueOf(UserId.from(OTHER_ID)),
    });
    await this.outcome.record(() => register.execute(registerRequest(name, password)));
    this.rows = await database.db.select().from(users);
    return this;
  }

  thenTheRegistrationFailsWithUsernameTaken(): void {
    expect(this.outcome.value()).toEqual({ ok: false, error: { kind: 'username-taken' } });
  }

  // The store holds exactly this account, with the hash of its password and
  // never the plain password.
  thenTheStoreHoldsTheAccountOf(id: string, name: string, hash: string): void {
    expect(this.rows).toEqual([{ id, username: name, usernameKey: name, passwordHash: hash }]);
  }

  private store(): TestDatabase {
    if (this.database === undefined) {
      throw new Error('Open the store before the given or when step.');
    }
    return this.database;
  }

  private repositoryOf(): DrizzleUserRepository {
    if (this.repository === undefined) {
      throw new Error('Open the store before the given or when step.');
    }
    return this.repository;
  }
}

// Builds the User of a stored account through its factories.
function userNamed(id: string, name: string, hash: string): User {
  const username = Username.create(name);
  if (!username.ok) {
    throw new Error(`invalid test username ${name}`);
  }
  return User.register(valueOf(UserId.from(id)), username.value, valueOf(PasswordHash.from(hash)));
}
