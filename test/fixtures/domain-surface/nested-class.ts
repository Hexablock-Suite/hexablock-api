import type { GameId } from '../../../src/domain/shared/game-id.js';
import type { Score } from '../../../src/domain/progress/score.js';

// Wrong example: a class that a namespace declares. The gate reads it like a
// class at the top level of the file.
export namespace Archive {
  export class Folio {
    readonly page: Score;

    constructor(page: Score) {
      this.page = page;
    }

    getPage(): Score {
      return this.page;
    }

    leaf(): Score {
      return this.page;
    }

    rename(text: string): void {
      void text;
    }
  }

  // Right example: private fields, a boolean query and no raw value.
  export class Margin {
    private readonly mark: Score;

    constructor(mark: Score) {
      this.mark = mark;
    }

    isMarked(): boolean {
      return this.mark.equals(this.mark);
    }
  }
}

// Wrong examples: a class declaration and a class expression that a function
// declares.
export function openLedger(owner: GameId, score: Score): boolean {
  class Entry {
    readonly owner: GameId;

    constructor(owner: GameId) {
      this.owner = owner;
    }

    relabel(label: string): void {
      void label;
    }
  }

  const Crate = class {
    readonly #score: Score;

    constructor(score: Score) {
      this.#score = score;
    }

    entry(): Score {
      return this.#score;
    }
  };

  return new Entry(owner) !== undefined && new Crate(score) !== undefined;
}

// Wrong example: a class that a method of a class declares.
export class Workshop {
  private readonly bench: Score;

  constructor(bench: Score) {
    this.bench = bench;
  }

  isBuilt(): boolean {
    class Plan {
      readonly bench: Score;

      constructor(bench: Score) {
        this.bench = bench;
      }
    }

    return new Plan(this.bench) !== undefined;
  }
}

// Right example: a function whose class keeps its fields private.
export function sealLedger(score: Score): boolean {
  class Seal {
    private readonly score: Score;

    constructor(score: Score) {
      this.score = score;
    }

    isSealed(): boolean {
      return this.score.equals(this.score);
    }
  }

  return new Seal(score).isSealed();
}
