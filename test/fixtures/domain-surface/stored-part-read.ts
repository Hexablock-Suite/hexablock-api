import type { GameId } from '../../../src/domain/shared/game-id.js';
import type { Score } from '../../../src/domain/progress/score.js';
import type { ValueReceiver } from '../../../src/domain/shared/value-receiver.js';

// A record type that its module does not export. The gate reads classes and
// interfaces, so a record that a type alias names is not read. Public members
// of the class below name this record, so an interface here would be read and
// report its fields.
type Pair = {
  readonly best: Score;
  readonly last: Score;
};

// Wrong examples: a public method whose every return gives a stored part, or
// a copy of one, under a name that does not start with get.
export class Scoreboard {
  private readonly bestScore: Score;
  readonly #sealed: Score;
  private readonly lead: { readonly gameId: GameId };
  private readonly items: readonly Score[];
  private readonly record: Pair;
  private readonly structured: Pair;
  private readonly waiting: Promise<boolean>;
  private readonly maybeSeen: boolean | undefined;

  constructor(
    best: Score,
    sealed: Score,
    lead: { readonly gameId: GameId },
    items: Score[],
    record: Pair,
  ) {
    this.bestScore = best;
    this.#sealed = sealed;
    this.lead = lead;
    this.items = items;
    this.record = record;
    this.structured = record;
    this.waiting = Promise.resolve(true);
    this.maybeSeen = undefined;
  }

  best(): Score {
    return this.bestScore;
  }

  sealed(): Score {
    return this.#sealed;
  }

  leadGame(): GameId {
    return this.lead.gameId;
  }

  spread(): Score[] {
    return [...this.items];
  }

  sliced(): readonly Score[] {
    return this.items.slice();
  }

  asSet(): Set<Score> {
    return new Set(this.items);
  }

  copied(): readonly Score[] {
    return Array.from(this.items);
  }

  recorded(): Pair {
    return { ...this.record };
  }

  cloned(): Pair {
    return structuredClone(this.structured);
  }

  cast(): readonly Score[] {
    return this.items as readonly Score[];
  }

  // A cast and parentheses do not hide the copy.
  parenthesized(): Score[] {
    return (this.items as Score[]).slice();
  }

  // Only a boolean passes. A promise of a boolean and an optional boolean do not.
  pending(): Promise<boolean> {
    return this.waiting;
  }

  perhaps(): boolean | undefined {
    return this.maybeSeen;
  }

  // Every return gives a stored part, so the branch does not matter.
  either(first: boolean): Score {
    if (first) {
      return this.bestScore;
    }
    return this.#sealed;
  }
}

// Wrong example: the class is not exported, and its method reads a field.
class Hidden {
  private readonly score: Score;

  constructor(score: Score) {
    this.score = score;
  }

  held(): Score {
    return this.score;
  }
}

// Wrong example: a class expression that the module keeps to itself. An
// exported one cannot have a private field, because TypeScript cannot write
// its declaration.
const Shelf = class {
  readonly #score: Score;

  constructor(score: Score) {
    this.#score = score;
  }

  entry(): Score {
    return this.#score;
  }
};

export function holdOf(score: Score): Hidden {
  return new Hidden(score);
}

// Right examples: a boolean, a new value, a call of an operation, a delivery,
// a mixed body, a private method and a static method.
export class Tally {
  private static readonly empty: Score | undefined = undefined;
  private readonly total: Score;
  private readonly seen: boolean;

  constructor(total: Score, seen: boolean) {
    this.total = total;
    this.seen = seen;
  }

  hasSeen(): boolean {
    return this.seen;
  }

  // The resolved return type is boolean, so no written type is needed.
  isSeen() {
    return this.seen;
  }

  isBetterThan(other: Tally): boolean {
    return this.total.isHigherThan(other.total);
  }

  equals(other: Tally): boolean {
    return this.total.equals(other.total);
  }

  withSeen(): Tally {
    return new Tally(this.total, true);
  }

  // One return gives another value, so the body does not only read.
  totalOrFresh(fresh: Score | undefined): Score | undefined {
    if (fresh === undefined) {
      return this.total;
    }
    return fresh;
  }

  deliverTo(receiver: ValueReceiver<boolean>): void {
    receiver.receive(this.seen);
  }

  static none(): Score | undefined {
    return this.empty;
  }

  private stored(): Score {
    return this.total;
  }
}
