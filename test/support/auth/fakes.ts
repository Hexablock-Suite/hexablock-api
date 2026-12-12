import { type UserRow, UserRowMapper } from '../../../src/adapters/persistence/user-row.mapper.js';
import { receiveKeyOf, receiveValueOf } from '../../../src/adapters/received.js';
import type { SessionToken } from '../../../src/application/auth/session-token.js';
import type { PasswordHasher } from '../../../src/application/ports/password-hasher.js';
import type { TokenIssuer } from '../../../src/application/ports/token-issuer.js';
import type { UserIdGenerator } from '../../../src/application/ports/user-id-generator.js';
import type { UserRepository } from '../../../src/application/ports/user-repository.js';
import { err, ok, type Result } from '../../../src/domain/shared/result.js';
import type { Password } from '../../../src/domain/user/password.js';
import type { PasswordAttempt } from '../../../src/domain/user/password-attempt.js';
import { PasswordHash } from '../../../src/domain/user/password-hash.js';
import type { PasswordVerifier } from '../../../src/domain/user/password-verifier.js';
import type { User } from '../../../src/domain/user/user.js';
import { UserId } from '../../../src/domain/shared/user-id.js';
import type { Username } from '../../../src/domain/shared/username.js';
import { userPartsOf } from '../recording-receiver.js';
import { testUserId } from '../user-ids.js';
import { valueOf } from '../result.js';

// Test doubles for the account ports. Each one is plain and predictable,
// so a use case test can read the stored state. A double is border code, as
// an adapter is: it receives the parts that a User delivers.

// Test double for the UserRepository port. It keeps one row per id, written
// and read through UserRowMapper, as the Drizzle adapter keeps rows. So each
// user that it gives is a new copy.
export class InMemoryUserRepository implements UserRepository {
  private readonly rowsById = new Map<string, UserRow>();

  // Finds the row by the key of the name, as the Drizzle adapter does
  // (#144). A stored value that breaks its rule rejects the read.
  async findByUsername(username: Username): Promise<User | null> {
    const row = this.rowWithKey(receiveKeyOf(username));
    return row === undefined ? null : UserRowMapper.toEntity(row);
  }

  // No contract suite compares this fake with the Drizzle adapter.
  async isUsernameTaken(username: Username): Promise<boolean> {
    return this.rowWithKey(receiveKeyOf(username)) !== undefined;
  }

  // The check and the write run in one step, as the unique index of the
  // Drizzle adapter refuses the second of two sign-ups that race.
  async add(user: User): Promise<Result<void, 'username-taken'>> {
    const row = UserRowMapper.toRow(user);
    if (this.rowWithKey(row.usernameKey) !== undefined) {
      return err('username-taken');
    }
    this.storeRow(row);
    return ok(undefined);
  }

  async exists(id: UserId): Promise<boolean> {
    return this.rowsById.has(receiveValueOf(id));
  }

  // Writes one row as it is, with no check, as a manual change of the
  // database can write it. So a test can store a row that breaks a rule. The
  // row takes the place of the stored row of its id.
  storeRow(row: UserRow): void {
    this.rowsById.set(row.id, row);
  }

  // Every stored row, as it is, in the order of the sign-ups.
  all(): UserRow[] {
    return [...this.rowsById.values()];
  }

  // Removes every row.
  clear(): void {
    this.rowsById.clear();
  }

  private rowWithKey(key: string): UserRow | undefined {
    return this.all().find((row) => row.usernameKey === key);
  }
}

// The hash is the plain password with a prefix. Tests can see that the
// use case stores the hasher output, not the plain password. As the scrypt
// adapter does, this double receives the text of the Password and of the
// PasswordAttempt.
export class PrefixPasswordHasher implements PasswordHasher {
  async hash(password: Password): Promise<PasswordHash> {
    return valueOf(PasswordHash.from(`hashed:${receiveValueOf(password)}`));
  }

  async verify(attempt: PasswordAttempt, hash: PasswordHash): Promise<boolean> {
    return hash.equals(valueOf(PasswordHash.from(`hashed:${receiveValueOf(attempt)}`)));
  }
}

const TOKEN_PREFIX = 'token-for:';

export class PrefixTokenIssuer implements TokenIssuer {
  issue(user: User): SessionToken {
    return `${TOKEN_PREFIX}${receiveValueOf(userPartsOf(user).id)}`;
  }

  // Like JwtTokenIssuer, it returns null for a subject that is not a UUID.
  verify(token: SessionToken): UserId | null {
    if (!token.startsWith(TOKEN_PREFIX)) return null;
    try {
      return valueOf(UserId.from(token.slice(TOKEN_PREFIX.length)));
    } catch {
      return null;
    }
  }
}

// Gives testUserId(1), testUserId(2) and so on.
export class SequenceUserIdGenerator implements UserIdGenerator {
  private count = 0;

  next(): UserId {
    this.count += 1;
    return valueOf(UserId.from(testUserId(this.count)));
  }
}

// Test double for the PasswordVerifier port. It keeps each call and gives
// the answer that the caller sets.
export class RecordingVerifier implements PasswordVerifier {
  readonly calls: (readonly [PasswordAttempt, PasswordHash])[] = [];

  constructor(private readonly answer: boolean) {}

  verify(attempt: PasswordAttempt, hash: PasswordHash): Promise<boolean> {
    this.calls.push([attempt, hash]);
    return Promise.resolve(this.answer);
  }
}

// A verifier that rejects with the given failure, as a broken hasher does.
export function failingVerifier(failure: unknown): PasswordVerifier {
  return {
    verify: () => Promise.reject(failure),
  };
}
