import { receiveUserOf, type UserValues } from '../../../src/adapters/received.js';
import { PasswordAttempt } from '../../../src/domain/user/password-attempt.js';
import type { PasswordVerifier } from '../../../src/domain/user/password-verifier.js';
import { User } from '../../../src/domain/user/user.js';
import { RecordingVerifier, failingVerifier } from '../auth/fakes.js';
import { type AccountTexts, UserMother } from '../object-mother/user-mother.js';
import { userPartsOf } from '../recording-receiver.js';
import { WhenOutcome } from './when-outcome.js';

// The two answers of one comparison: the user asks the other user, and the
// other user asks the user.
interface Comparison {
  readonly forward: boolean;
  readonly backward: boolean;
}

// Testing API of the aggregate root User (API-FR-01, #91, #98, #503). The
// given steps build the user through the Object Mother and set the answer of
// the verifier. The verifier is the double of the PasswordVerifier port, and
// it stays private: a test names no double. Each when step runs one operation
// of the root, and the then steps read its outcome. The border reads the
// values of the user through its delivery, as the repository does. A then
// step fails when its when step did not run.
export class UserTestApi {
  private user: User | undefined;
  private verifier: PasswordVerifier = new RecordingVerifier(false);
  private recording: RecordingVerifier | undefined;
  private attempt: PasswordAttempt | undefined;
  private readonly comparison = new WhenOutcome<Comparison>();
  private readonly delivery = new WhenOutcome<UserValues>();
  private readonly restoration = new WhenOutcome<User>();
  private readonly json = new WhenOutcome<readonly string[]>();
  private readonly check = new WhenOutcome<boolean>();

  // A user built through its factory, with the texts that the case names.
  givenAUser(texts: AccountTexts): this {
    this.user = UserMother.registered(texts);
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

  // Compares the user, in both directions, with another user of these texts.
  async whenComparingWithAUser(texts: AccountTexts): Promise<this> {
    const user = this.userOf();
    const other = UserMother.registered(texts);
    await this.comparison.record(() =>
      Promise.resolve({ forward: user.equals(other), backward: other.equals(user) }),
    );
    return this;
  }

  // The border receives the value of each part of the delivery.
  async whenTheBorderReceivesTheDelivery(): Promise<this> {
    const user = this.userOf();
    await this.delivery.record(() => Promise.resolve(receiveUserOf(user)));
    return this;
  }

  // Restores a second user from the parts that the first one delivers.
  async whenRestoringFromTheDeliveredParts(): Promise<this> {
    const user = this.userOf();
    await this.restoration.record(() => {
      const { id, username, passwordHash } = userPartsOf(user);
      return Promise.resolve(User.restore(id, username, passwordHash));
    });
    return this;
  }

  // JSON writes the user alone and as a field of another object, as a logger
  // or an error body does.
  async whenJsonWritesTheUser(): Promise<this> {
    const user = this.userOf();
    await this.json.record(() => Promise.resolve([JSON.stringify(user), JSON.stringify({ user })]));
    return this;
  }

  async whenCheckingTheTypedPassword(typed: string): Promise<this> {
    const user = this.userOf();
    this.attempt = PasswordAttempt.of(typed);
    const attempt = this.attempt;
    await this.check.record(() => user.passwordMatches(attempt, this.verifier));
    return this;
  }

  thenTheyAreTheSameUser(): void {
    expect(this.comparison.value()).toEqual({ forward: true, backward: true });
  }

  thenTheyAreNotTheSameUser(): void {
    expect(this.comparison.value()).toEqual({ forward: false, backward: false });
  }

  thenTheBorderReceivesTheId(id: string): void {
    expect(this.delivery.value().id).toBe(id);
  }

  thenTheBorderReceivesTheUsername(username: string): void {
    expect(this.delivery.value().username).toBe(username);
  }

  thenTheBorderReceivesTheUsernameKey(key: string): void {
    expect(this.delivery.value().usernameKey).toBe(key);
  }

  thenTheBorderReceivesTheHash(hash: string): void {
    expect(this.delivery.value().passwordHash).toBe(hash);
  }

  thenTheRestoredUserIsTheSameUser(): void {
    const restored = this.restoration.value();
    expect(restored.equals(this.userOf())).toBe(true);
    expect(this.userOf().equals(restored)).toBe(true);
  }

  // The border receives the same values from both users.
  thenTheRestoredUserDeliversTheSameValues(): void {
    expect(receiveUserOf(this.restoration.value())).toEqual(receiveUserOf(this.userOf()));
  }

  // The user holds this hash, and no JSON shows its text. The first check
  // proves that the text is the hash of the user.
  thenJsonDoesNotShowTheHash(hash: string): void {
    const texts = this.json.value();
    expect(receiveUserOf(this.userOf()).passwordHash).toBe(hash);
    expect(texts).toHaveLength(2);
    for (const text of texts) {
      expect(text).not.toContain(hash);
    }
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
    expect(calls[0][1]).toBe(userPartsOf(this.userOf()).passwordHash);
  }

  private userOf(): User {
    if (this.user === undefined) {
      throw new Error('Give the user before the when step.');
    }
    return this.user;
  }
}
