import { UserId } from '../../../src/domain/shared/user-id.js';
import { Username } from '../../../src/domain/shared/username.js';
import { PasswordAttempt } from '../../../src/domain/user/password-attempt.js';
import { PasswordHash } from '../../../src/domain/user/password-hash.js';
import type { PasswordVerifier } from '../../../src/domain/user/password-verifier.js';
import { User } from '../../../src/domain/user/user.js';
import { RecordingVerifier, failingVerifier } from '../auth/fakes.js';
import { valueOf } from '../result.js';
import { testUserId } from '../user-ids.js';
import { WhenOutcome } from './when-outcome.js';

// Testing API of the password check of User (API-FR-01, #91, #98). The
// verifier is the double of the PasswordVerifier port, and it stays private:
// a test names no double. The given steps build the user and set the answer
// of the verifier, the when step checks a typed password, and the then steps
// check the answer and what the verifier received. A then step fails when no
// when step ran.
export class UserTestApi {
  private hash: PasswordHash | undefined;
  private user: User | undefined;
  private verifier: PasswordVerifier = new RecordingVerifier(false);
  private recording: RecordingVerifier | undefined;
  private attempt: PasswordAttempt | undefined;
  private readonly check = new WhenOutcome<boolean>();

  // The user of user 1, built through its factory, with this hash text.
  givenAUserWithHash(username: string, hash: string): this {
    const name = Username.create(username);
    if (!name.ok) {
      throw new Error(`invalid test username ${username}`);
    }
    this.hash = valueOf(PasswordHash.from(hash));
    this.user = User.register(valueOf(UserId.from(testUserId(1))), name.value, this.hash);
    return this;
  }

  // The verifier gives this answer to every check and keeps each call.
  givenTheVerifierAnswers(answer: boolean): this {
    this.recording = new RecordingVerifier(answer);
    this.verifier = this.recording;
    return this;
  }

  // The verifier rejects with this failure, as a broken hasher does.
  givenTheVerifierFailsWith(failure: unknown): this {
    this.verifier = failingVerifier(failure);
    return this;
  }

  async whenCheckingTheTypedPassword(typed: string): Promise<this> {
    const user = this.userOf();
    this.attempt = PasswordAttempt.of(typed);
    const attempt = this.attempt;
    await this.check.record(() => user.passwordMatches(attempt, this.verifier));
    return this;
  }

  thenThePasswordMatches(): void {
    expect(this.check.value()).toBe(true);
  }

  thenThePasswordDoesNotMatch(): void {
    expect(this.check.value()).toBe(false);
  }

  // The check rejects with this very failure of the verifier. It does not
  // turn it into an answer.
  thenTheCheckRejectsWith(failure: unknown): void {
    expect(this.check.rejection()).toBe(failure);
  }

  // The verifier got the very attempt that was typed and the very hash of
  // the user, once.
  thenTheVerifierGotTheAttemptAndTheHashOfTheUser(): void {
    this.check.ran();
    const calls = this.recording?.calls ?? [];
    expect(calls).toHaveLength(1);
    expect(calls[0][0]).toBe(this.attempt);
    expect(calls[0][1]).toBe(this.hash);
  }

  private userOf(): User {
    if (this.user === undefined) {
      throw new Error('Give the user before the when step.');
    }
    return this.user;
  }
}
