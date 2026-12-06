import { err, ok, type Result } from '../shared/result.js';
import type { ElapsedTime } from '../shared/elapsed-time.js';
import { LevelsCompleted } from './levels-completed.js';
import type { Moves } from '../shared/moves.js';
import type { Stars } from '../shared/stars.js';
import type { LevelResult } from './level-result.js';

// The code of the broken rule. The border writes the message.
export type StandingProblem = 'no-level-completed';

// The receiver of the four totals of a Standing. Standing.deliverTo() calls
// it once. Only the border implements it, for example a DTO mapper.
export interface StandingReceiver {
  receive(
    stars: Stars,
    levelsCompleted: LevelsCompleted,
    moves: Moves,
    elapsedTime: ElapsedTime,
  ): void;
}

// Value object for the totals of one player over the levels of one game that
// the player completed: the stars, the count of levels, the moves and the
// time. The factory adds the parts of every level result of the player up
// (S3-03). Standing holds the order of the global board of Fit and Sort
// (S3-03).
export class Standing {
  private constructor(
    private readonly stars: Stars,
    private readonly levelsCompleted: LevelsCompleted,
    private readonly moves: Moves,
    private readonly elapsedTime: ElapsedTime,
  ) {}

  // A standing ranks a player who completed at least one level of the game:
  // each result of the list is one completed level, and the totals add the
  // parts of every result up. A player who arrives with no result completed
  // no level, so the factory refuses the list. A total that leaves the safe
  // non-negative integers is a defect of the code, as the position of a row
  // of a board is (#195), and plus() refuses it with a RangeError.
  static of(results: readonly LevelResult[]): Result<Standing, StandingProblem> {
    if (results.length === 0) {
      return err('no-level-completed');
    }
    return ok(
      new Standing(
        addedStarsOf(results),
        levelsCompletedOf(results.length),
        addedMovesOf(results),
        addedTimeOf(results),
      ),
    );
  }

  // Delivers the four totals to a receiver of the border. No operation returns them.
  deliverTo(receiver: StandingReceiver): void {
    receiver.receive(this.stars, this.levelsCompleted, this.moves, this.elapsedTime);
  }

  // Two standings are equal when every total is equal.
  equals(other: Standing): boolean {
    return (
      this.stars.equals(other.stars) &&
      this.levelsCompleted.equals(other.levelsCompleted) &&
      this.moves.equals(other.moves) &&
      this.elapsedTime.equals(other.elapsedTime)
    );
  }

  // The order of S3-03: more stars wins, then more levels completed, then
  // fewer moves, then less time. A full tie is not better.
  isBetterThan(other: Standing): boolean {
    if (!this.stars.equals(other.stars)) {
      return this.stars.isMoreThan(other.stars);
    }
    if (!this.levelsCompleted.equals(other.levelsCompleted)) {
      return this.levelsCompleted.isMoreThan(other.levelsCompleted);
    }
    if (!this.moves.equals(other.moves)) {
      return this.moves.isFewerThan(other.moves);
    }
    return this.elapsedTime.isShorterThan(other.elapsedTime);
  }
}

// The total of the stars of every result. plus() adds the parts up in the
// order of the list.
function addedStarsOf(results: readonly LevelResult[]): Stars {
  return results.map((result) => result.earnedStars()).reduce((one, other) => one.plus(other));
}

// The total of the moves of every result.
function addedMovesOf(results: readonly LevelResult[]): Moves {
  return results.map((result) => result.usedMoves()).reduce((one, other) => one.plus(other));
}

// The total of the time of every result.
function addedTimeOf(results: readonly LevelResult[]): ElapsedTime {
  return results.map((result) => result.takenTime()).reduce((one, other) => one.plus(other));
}

// The count of the results: each result is one completed level, so a level
// counts once (DS-12). The list is not empty, so the count is 1 or more and
// the factory cannot fail; a failed Result would be a defect of the code,
// as the position of a row of a board is (#195).
function levelsCompletedOf(count: number): LevelsCompleted {
  const levelsCompleted = LevelsCompleted.of(count);
  if (!levelsCompleted.ok) {
    throw new RangeError(
      `The count of completed levels ${count} breaks the rule ${levelsCompleted.error}.`,
    );
  }
  return levelsCompleted.value;
}
