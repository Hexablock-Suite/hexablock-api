import { err, ok, type Result } from '../shared/result.js';
import type { ElapsedTime } from '../shared/elapsed-time.js';
import { LevelsCompleted } from './levels-completed.js';
import type { Moves } from '../shared/moves.js';
import type { Stars } from '../shared/stars.js';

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

// One completed level of a player, as the fold of Standing.of() sees it: it
// gives the standing of its one level. LevelResult fits it, so this file
// imports no LevelResult, and level-result.ts imports Standing with no cycle
// of imports (rule R-domain-no-cycles, #396).
export interface CompletedLevel {
  standing(): Standing;
}

// Value object for the totals of one player over the levels of one game that
// the player completed: the stars, the count of levels, the moves and the
// time. The factory folds the standing of every level result of the player
// with plus() (S3-03). Standing holds the order of the global board of Fit and
// Sort (S3-03).
export class Standing {
  private constructor(
    private readonly stars: Stars,
    private readonly levelsCompleted: LevelsCompleted,
    private readonly moves: Moves,
    private readonly elapsedTime: ElapsedTime,
  ) {}

  // A standing ranks a player who completed at least one level of the game:
  // each result of the list is one completed level, and the totals add the
  // standing of every result up, in the order of the list. A player who
  // arrives with no result completed no level, so the factory refuses the
  // list. A total that leaves the safe non-negative integers is a defect of
  // the code, as the position of a row of a board is (#195), and plus()
  // refuses it with a RangeError.
  static of(results: readonly CompletedLevel[]): Result<Standing, StandingProblem> {
    if (results.length === 0) {
      return err('no-level-completed');
    }
    return ok(results.map((result) => result.standing()).reduce((one, other) => one.plus(other)));
  }

  // The standing of one completed level: its own stars, moves and time, and
  // one level completed. A LevelResult builds it from its own parts, so no
  // part leaves the result (#396).
  static ofLevel(stars: Stars, moves: Moves, elapsedTime: ElapsedTime): Standing {
    return new Standing(stars, LevelsCompleted.one(), moves, elapsedTime);
  }

  // The totals of both standings added up. A class reads the private fields of
  // another instance of itself, so the sum needs no read of a part.
  plus(other: Standing): Standing {
    return new Standing(
      this.stars.plus(other.stars),
      this.levelsCompleted.plus(other.levelsCompleted),
      this.moves.plus(other.moves),
      this.elapsedTime.plus(other.elapsedTime),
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
