import type { Result } from '../shared/result.js';
import { Username, type UsernameProblem } from '../shared/username.js';
import type { ValueReceiver } from '../shared/value-receiver.js';

// The text that a player types as the username at sign-in. It is not a
// Username: a typed text can break the rule of a name, and sign-in still
// answers for it. So the attempt has no rule of its own, and its factory
// cannot fail. toUsername() gives the answer of Username.create() (#332).
//
// The text is an ECMAScript private field, as in PasswordAttempt. A player
// can type a password into the username field by mistake. So the text is no
// property of the object at run time: JSON.stringify(), util.inspect() and a
// logger show no text.
export class UsernameAttempt {
  readonly #typed: string;

  private constructor(typed: string) {
    this.#typed = typed;
  }

  // Takes the text as the player typed it. Every text is an attempt, also the empty text.
  static of(typed: string): UsernameAttempt {
    return new UsernameAttempt(typed);
  }

  // Gives the Username of the typed text, or the code of the broken rule.
  // The factory of Username holds the rule.
  toUsername(): Result<Username, UsernameProblem> {
    return Username.create(this.#typed);
  }

  // Delivers the typed text to a receiver of the border. No operation returns it.
  deliverTo(receiver: ValueReceiver<string>): void {
    receiver.receive(this.#typed);
  }
}
