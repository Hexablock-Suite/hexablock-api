import { err, ok, type Result } from './result.js';
import type { ValueReceiver } from './value-receiver.js';

// The code of the broken rule. The border writes the message (decision 11).
export type ElapsedTimeProblem = 'invalid-elapsed-time';

// Value object for the time that a player takes in one level, in milliseconds. It is a non-negative
// safe integer.
export class ElapsedTime {
  private constructor(private readonly value: number) {}

  static ofMs(value: number): Result<ElapsedTime, ElapsedTimeProblem> {
    return Number.isSafeInteger(value) && value >= 0
      ? ok(new ElapsedTime(value))
      : err('invalid-elapsed-time');
  }

  // Delivers the value to a receiver of the border. No operation returns it.
  deliverTo(receiver: ValueReceiver<number>): void {
    receiver.receive(this.value);
  }

  // The total of both values: the time of one play or total added to the
  // time of another. The parts are built, so the only broken rule left is
  // a total outside the safe non-negative integers, which is a defect of
  // the code, as the position of a row of a board is (#195). The largest
  // time of a play added to itself stays inside them.
  plus(other: ElapsedTime): ElapsedTime {
    const total = this.value + other.value;
    if (!Number.isSafeInteger(total) || total < 0) {
      throw new RangeError(`The total of time ${total} is not a non-negative safe integer.`);
    }
    return new ElapsedTime(total);
  }

  equals(other: ElapsedTime): boolean {
    return this.value === other.value;
  }

  // Less time is the better result (DS-4). An equal time is not shorter.
  isShorterThan(other: ElapsedTime): boolean {
    return this.value < other.value;
  }
}
