import { DrizzleUserRepository } from '../../../src/adapters/persistence/drizzle-user-repository.js';
import { users } from '../../../src/adapters/persistence/schema.js';
import { type LoginProblem, LoginUseCase } from '../../../src/application/auth/login.use-case.js';
import type { SessionToken } from '../../../src/application/auth/session-token.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { PrefixPasswordHasher, PrefixTokenIssuer } from '../auth/fakes.js';
import { loginRequest } from '../auth/requests.js';
import { createTestDatabase, type TestDatabase } from '../test-database.js';
import { Arrangements } from './arrangements.js';
import { WhenOutcome } from './when-outcome.js';

// The raw row of the users table, as the store keeps it.
export interface StoredAccountRow {
  readonly id: string;
  readonly username: string;
  readonly usernameKey: string;
  readonly passwordHash: string;
}

// Testing API of LoginUseCase on the real store (API-FR-01,
// R-database-harness). It builds the use case with DrizzleUserRepository on
// an in-memory PGlite store, which a hook of the test opens and closes. The
// hasher and the token issuer are the doubles of the account ports. The
// given step queues a raw account row, so a test can store an account that
// no sign-up could store. The when step writes the queued rows before it
// signs in, and a failed write fails that step. The then steps check the
// answer and the raw rows of the store. A then step fails when no when step
// ran.
export class LoginStoreTestApi {
  private database: TestDatabase | undefined;
  private rows: StoredAccountRow[] = [];
  private readonly arrangements = new Arrangements();
  private readonly outcome = new WhenOutcome<Result<SessionToken, LoginProblem>>();

  // Opens the store before the tests, in a hook: the boot of PGlite and its
  // migrations take seconds on a loaded machine.
  async openTheStore(): Promise<this> {
    this.database = await createTestDatabase();
    return this;
  }

  async closeTheStore(): Promise<void> {
    await this.database?.close();
  }

  // Queues the account row for the users table. The when step writes it
  // straight into the table. The repository refuses to store a name that
  // breaks its rule, so the row skips it.
  givenTheStoredAccountRow(row: StoredAccountRow): this {
    this.arrangements.add(() => this.store().db.insert(users).values(row));
    return this;
  }

  // Signs in with the username and the typed text, as AuthDtoMapper builds
  // them, then reads the raw rows of the store.
  async whenSigningIn(username: string, typed: string): Promise<this> {
    const { db } = this.store();
    await this.arrangements.run();
    const login = new LoginUseCase(
      new DrizzleUserRepository(db),
      new PrefixPasswordHasher(),
      new PrefixTokenIssuer(),
    );
    await this.outcome.record(() => login.execute(loginRequest(username, typed)));
    this.rows = await db.select().from(users);
    return this;
  }

  // The sign-in rejects with this error, a server fault, and gives no answer
  // of the client, such as invalid-credentials.
  thenTheSignInRejectsWith(message: string): void {
    expect(this.outcome.rejection()).toEqual(new Error(message));
  }

  thenTheStoreStillHolds(row: StoredAccountRow): void {
    this.outcome.ran();
    expect(this.rows).toEqual([row]);
  }

  private store(): TestDatabase {
    if (this.database === undefined) {
      throw new Error('Open the store before the given or when step.');
    }
    return this.database;
  }
}
