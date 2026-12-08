import type { Score } from '../../../src/domain/progress/score.js';

// Wrong examples: a record type that its module does not export, named by a
// public member of an exported class or interface. The record is part of the
// surface, so the gate reads it like an exported interface. The gate reads
// classes and interfaces, so a record that a type alias names is not read,
// exported or not.
interface Draft {
  readonly best: Score;
}

interface Verdict {
  readonly last: Score;
}

interface Outcome {
  readonly total: Score;
}

interface Pairing {
  readonly left: Score;
}

interface Batch {
  readonly size: Score;
}

interface Echo {
  readonly mark: Score;
}

// Right examples: no public member names the record, or only a private
// member does.
interface Scratch {
  readonly note: Score;
}

interface Unused {
  readonly lone: Score;
}

export class Desk {
  private readonly pad: Scratch | undefined = undefined;

  // A parameter type.
  accept(draft: Draft): boolean {
    return draft !== undefined;
  }

  // A written return type.
  judge(): Verdict {
    return this.verdictOf();
  }

  // A return type that the checker resolves.
  settle() {
    return this.outcomeOf();
  }

  // A type argument and a union.
  batchOf(): readonly Batch[] {
    return [];
  }

  echoed(): Promise<Echo | undefined> {
    return Promise.resolve(undefined);
  }

  isPadded(): boolean {
    return this.pad !== undefined && this.private(this.pad) !== undefined;
  }

  private verdictOf(): Verdict {
    return { last: undefined as unknown as Score };
  }

  private outcomeOf(): Outcome {
    return { total: undefined as unknown as Score };
  }

  private private(note: Scratch): Scratch {
    return note;
  }
}

export interface Matcher {
  pair(): Pairing;
}
