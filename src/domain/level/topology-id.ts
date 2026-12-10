import { err, ok, type Result } from '../shared/result.js';
import type { ValueReceiver } from '../shared/value-receiver.js';
import type { LevelProblem } from './level-problem.js';

// The characters of a topology id: one lowercase letter, then lowercase
// letters, digits or hyphens, as many as the name has. This text is their
// only home: TopologyId.of() checks it, and TOPOLOGY_ID_CHARACTERS delivers
// it to the border (#365).
const TOPOLOGY_ID_CHARACTERS_TEXT = '[a-z][a-z0-9-]*';

const ONLY_TOPOLOGY_CHARACTERS = new RegExp(`^${TOPOLOGY_ID_CHARACTERS_TEXT}$`);

// The allowed characters of a topology id. The object delivers them as a
// character class, and no operation returns them. The pattern of a topology
// id at the border receives them, as it receives the characters of
// GAME_ID_CHARACTERS. A TopologyId delivers a name, so the characters have
// their own object: a typo cannot store the characters as a name
// (decision 17).
export class TopologyIdCharacters {
  deliverTo(receiver: ValueReceiver<string>): void {
    receiver.receive(TOPOLOGY_ID_CHARACTERS_TEXT);
  }
}

export const TOPOLOGY_ID_CHARACTERS = new TopologyIdCharacters();

// Value object for the topology of a level (DS-6). It names how to read the
// coordinates of the level. It is an open value, not a closed list (decision
// 6): a new topology adds no code here, and the API never rejects a level only
// because its topology is not hex.
export class TopologyId {
  private constructor(private readonly value: string) {}

  static of(value: string): Result<TopologyId, LevelProblem> {
    return typeof value === 'string' && ONLY_TOPOLOGY_CHARACTERS.test(value)
      ? ok(new TopologyId(value))
      : err('invalid-topology');
  }

  // Delivers the value to a receiver of the border. No operation returns it.
  deliverTo(receiver: ValueReceiver<string>): void {
    receiver.receive(this.value);
  }

  equals(other: TopologyId): boolean {
    return this.value === other.value;
  }
}
