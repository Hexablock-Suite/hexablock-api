import { LevelEditors } from '../../../src/domain/user/level-editors.js';
import { PasswordHash } from '../../../src/domain/user/password-hash.js';
import { User } from '../../../src/domain/user/user.js';
import { UserId } from '../../../src/domain/shared/user-id.js';
import { Username } from '../../../src/domain/shared/username.js';
import { valueOf } from '../result.js';
import { testUserId } from '../user-ids.js';

// The plain texts of one account, as a test names them. The default id is
// testUserId(1), the default name is ada, and no test checks the default hash.
export interface AccountTexts {
  readonly id?: string;
  readonly username?: string;
  readonly hash?: string;
}

// Object Mother of the user data of the tests. It builds domain values with
// the public factories only: the constructor of User is private. It knows no
// test double.
export class UserMother {
  // The id of user n: testUserId(n).
  static id(n: number): UserId {
    return valueOf(UserId.from(testUserId(n)));
  }

  // The stored account of user 1, ada, with a hash that no test checks.
  static ada(): User {
    return User.register(
      UserMother.id(1),
      valueOf(Username.create('ada')),
      valueOf(PasswordHash.from('scrypt$hash')),
    );
  }

  // The stored account of user n, player-n, with a hash that no test checks.
  static account(n: number): User {
    return User.register(
      UserMother.id(n),
      valueOf(Username.create(`player-${n}`)),
      valueOf(PasswordHash.from('scrypt$hash')),
    );
  }

  // A new account with the texts that a test names. A text that breaks its
  // rule throws here.
  static registered({
    id = testUserId(1),
    username = 'ada',
    hash = 'scrypt$hash',
  }: AccountTexts = {}): User {
    return User.register(
      valueOf(UserId.from(id)),
      valueOf(Username.create(username)),
      valueOf(PasswordHash.from(hash)),
    );
  }

  // The list of level editors that holds the id of each user n.
  static levelEditors(users: readonly number[]): LevelEditors {
    return LevelEditors.of(users.map((n) => UserMother.id(n)));
  }
}
