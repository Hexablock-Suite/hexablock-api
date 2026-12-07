import { err, ok, type Result } from '../shared/result.js';
import type { ValueReceiver } from '../shared/value-receiver.js';

// The code of the broken rule. The border writes the message.
export type LevelsCompletedProblem = 'invalid-levels-completed';

// Value object for the number of levels of one game that a player completed
// (S3-03). A level counts when the player has a stored result for it. The
// progress keeps one result per level (DS-12), so a level counts once. The
// count is a non-negative safe integer.
export class LevelsCompleted {
  private constructor(private readonly value: number) {}

  static of(value: number): Result<LevelsCompleted, LevelsCompletedProblem> {
    return Number.isSafeInteger(value) && value >= 0
      ? ok(new LevelsCompleted(value))
      : err('invalid-levels-completed');
  }

  // The count of one completed level: the standing of one level result
  // starts from it (#396).
  static one(): LevelsCompleted {
    return new LevelsCompleted(1);
  }

  // Delivers the value to a receiver of the border. No operation returns it.
  deliverTo(receiver: ValueReceiver<number>): void {
    receiver.receive(this.value);
  }

  // The total of both counts. The parts are built, so the only broken rule
  // left is a total outside the safe non-negative integers, which is a defect
  // of the code, as the position of a row of a board is (#195).
  plus(other: LevelsCompleted): LevelsCompleted {
    const total = this.value + other.value;
    if (!Number.isSafeInteger(total) || total < 0) {
      throw new RangeError(
        `The total of levels completed ${total} is not a non-negative safe integer.`,
      );
    }
    return new LevelsCompleted(total);
  }

  equals(other: LevelsCompleted): boolean {
    return this.value === other.value;
  }

  // More levels completed is the better standing (S3-03). An equal count is not more.
  isMoreThan(other: LevelsCompleted): boolean {
    return this.value > other.value;
  }
}
