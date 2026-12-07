import { Rank } from './rank.js';
import { valueOrThrow } from '../shared/result.js';
import type { UserId } from '../shared/user-id.js';
import type { Username } from '../shared/username.js';

// The one operation that a value needs to be ranked on a board: it tells if
// this value is better than another value of its type. A full tie is not
// equality, so the interface asks no equals() (decision of #83). RankedBoard,
// BoardEntry and their receivers bound their value by it, so the bound is
// written once (#409).
export interface Rankable<T> {
  isBetterThan(other: T): boolean;
}

// The receiver of the rows of a RankedBoard. RankedBoard.deliverTo() calls it
// once per row, in board order. Only the border implements it, for example a
// DTO mapper.
export interface RankedBoardReceiver<T extends Rankable<T>> {
  receive(rank: Rank, entry: BoardEntry<T>): void;
}

// The receiver of the values of a BoardEntry. BoardEntry.deliverTo() calls it
// once. Only the border implements it, for example a DTO mapper.
export interface BoardEntryReceiver<T extends Rankable<T>> {
  receive(userId: UserId, username: Username, result: T): void;
}

// One entry of a board: the player, the name of the account of the player
// and the value that ranks the player. The name is the Username that the
// player typed at sign-up, so a client can show it (#230). RankedBoard.of()
// takes these entries, and the LeaderboardEntry type of layer 2 is an alias
// of this class, so the shape has one declaration (#213). The entry keeps
// its three values in private fields (#293): BoardEntry.of() takes them
// built, as LevelResult.of() takes the four parts of a result, the order
// asks the peer operations isBetterThan() and comesBeforeByUser(), and
// deliverTo() gives the values to a receiver of the border.
export class BoardEntry<T extends Rankable<T>> {
  private constructor(
    private readonly userId: UserId,
    private readonly username: Username,
    private readonly result: T,
  ) {}

  // Takes the three values built: the border builds them, as it builds every
  // domain value. No pair of built values breaks a rule, so the factory
  // cannot fail and gives the entry itself.
  static of<T extends Rankable<T>>(userId: UserId, username: Username, result: T): BoardEntry<T> {
    return new BoardEntry(userId, username, result);
  }

  // Tells if this entry ranks before the other: the value of this entry is
  // better than the value of the other. The tie of the board is not
  // equality (decision of #83), so the board asks isBetterThan() and never
  // equals().
  isBetterThan(other: BoardEntry<T>): boolean {
    return this.result.isBetterThan(other.result);
  }

  // Tells if this entry comes before the other by the account: a full tie
  // keeps the entries in the order of their userIds, so the board has one
  // fixed order.
  comesBeforeByUser(other: BoardEntry<T>): boolean {
    return this.userId.comesBefore(other.userId);
  }

  // Delivers the player, the name of the account and the value to a receiver
  // of the border. No operation returns them.
  deliverTo(receiver: BoardEntryReceiver<T>): void {
    receiver.receive(this.userId, this.username, this.result);
  }
}

// One row of the board, as the factory of the board keeps it: an entry and
// its rank.
interface Row<T extends Rankable<T>> {
  readonly rank: Rank;
  readonly entry: BoardEntry<T>;
}

// The ranked board of one leaderboard. The domain owns the order: the
// factory sorts the entries with the comparison of the value object of the
// board (DS-4, S3-03) and gives each row its rank, 1 plus the number of rows
// that are strictly better. So a full tie shares a rank, and the next rank
// skips: 1, 1, 3 (decision of #83). When neither entry beats the other, the
// tie is full, and the entries come out by userId ascending, so the board
// has one fixed order. A reader port only filters; the fold of Standing.of()
// adds the results of each player up, the use case
// holds the board that this factory builds and orders nothing, and the
// adapter adds no order (classes.md decision 2).
export class RankedBoard<T extends Rankable<T>> {
  private constructor(private readonly rows: readonly Row<T>[]) {}

  // The entries name the player and hold the value that ranks the player.
  // The factory takes them built and keeps its own copy, so the caller
  // cannot change the board afterwards.
  static of<T extends Rankable<T>>(entries: readonly BoardEntry<T>[]): RankedBoard<T> {
    const ordered = entries.toSorted((one, other) => {
      if (one.isBetterThan(other)) return -1;
      if (other.isBetterThan(one)) return 1;
      if (one.comesBeforeByUser(other)) return -1;
      return other.comesBeforeByUser(one) ? 1 : 0;
    });
    const rows: Row<T>[] = [];
    for (const [index, entry] of ordered.entries()) {
      const previous = rows.at(-1);
      const rank =
        previous !== undefined && !previous.entry.isBetterThan(entry)
          ? previous.rank
          : rankAt(index + 1);
      rows.push({ rank, entry });
    }
    return new RankedBoard(rows);
  }

  // Delivers the rows to a receiver of the border, in board order, one call
  // per row. No operation returns them.
  deliverTo(receiver: RankedBoardReceiver<T>): void {
    for (const { rank, entry } of this.rows) {
      receiver.receive(rank, entry);
    }
  }
}

// The factory of the board passes the position of a row, index + 1, which is
// always a whole number of 1 or more. So a failed Result is a defect of the
// code (#195).
function rankAt(position: number): Rank {
  return valueOrThrow(
    Rank.of(position),
    (problem) => new RangeError(`The position ${position} of a row breaks the rule ${problem}.`),
  );
}
