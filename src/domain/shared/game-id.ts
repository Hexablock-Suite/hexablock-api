import { err, ok, type Result } from './result.js';
import type { ValueReceiver } from './value-receiver.js';

// The code of the broken rule. The border writes the message (decision 11).
export type GameIdProblem = 'invalid-game-id';

// The characters of a game id: one lowercase letter, then lowercase letters,
// digits or hyphens, as many as the name has. This text is their only home:
// GameId.of() checks it, and GAME_ID_CHARACTERS delivers it to the border
// (#365).
const GAME_ID_CHARACTERS_TEXT = '[a-z][a-z0-9-]*';

const ONLY_GAME_ID_CHARACTERS = new RegExp(`^${GAME_ID_CHARACTERS_TEXT}$`);

// The allowed characters of a game id. The object delivers them as a
// character class, and no operation returns them. The pattern of the HTTP
// adapter receives them, as it receives the characters of
// USERNAME_CHARACTERS. A GameId delivers a name, so the characters have
// their own object: a typo cannot store the characters as a name
// (decision 17).
export class GameIdCharacters {
  deliverTo(receiver: ValueReceiver<string>): void {
    receiver.receive(GAME_ID_CHARACTERS_TEXT);
  }
}

export const GAME_ID_CHARACTERS = new GameIdCharacters();

// Value object for a game variant. It is an open value, not a closed list
// (classes.md decision 5): a new variant adds no code here.
export class GameId {
  private constructor(private readonly value: string) {}

  // Builds a gameId that the API already holds: a stored gameId or a name of
  // the composition root. A stored value keeps what it holds, so this factory
  // has no length bound. The bound of a gameId that a client sends lives at
  // the border (#135, #179).
  static of(value: string): Result<GameId, GameIdProblem> {
    return typeof value === 'string' && ONLY_GAME_ID_CHARACTERS.test(value)
      ? ok(new GameId(value))
      : err('invalid-game-id');
  }

  // Delivers the value to a receiver of the border. No operation returns it.
  deliverTo(receiver: ValueReceiver<string>): void {
    receiver.receive(this.value);
  }

  equals(other: GameId): boolean {
    return this.value === other.value;
  }
}
