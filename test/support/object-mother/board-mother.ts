import type { PlayerResultsEntry } from '../../../src/application/ports/global-board-reader.js';
import type { LevelResult } from '../../../src/domain/progress/level-result.js';
import { BoardEntry } from '../../../src/domain/progress/ranked-board.js';
import { Score } from '../../../src/domain/progress/score.js';
import { Username } from '../../../src/domain/shared/username.js';
import { valueOf } from '../result.js';
import { ProgressMother } from './progress-mother.js';
import { UserMother } from './user-mother.js';

// One row of the board of a level as a test names it: the player n and the
// values of the result of the level LEVEL_ID.
export interface LevelRow {
  readonly player: number;
  readonly stars: number;
  readonly moves: number;
  readonly elapsedMs: number;
}

// One row of the high scores of a game as a test names it.
export interface ScoreRow {
  readonly player: number;
  readonly score: number;
}

// One result of the list of a standing row, without its levelId: the mother
// names the level of each result by its place in the list.
export interface StandingResultRow {
  readonly stars: number;
  readonly moves: number;
  readonly elapsedMs: number;
}

// One row of the standings of a game as a test names it. A given step names
// the level results of the player, and a row that names none decomposes its
// totals into one result per level. A then step states the four totals: a
// row that names no moves has 10 moves, and a row that names no time has 40
// seconds.
export interface StandingRow {
  readonly player: number;
  readonly stars?: number;
  readonly levels?: number;
  readonly moves?: number;
  readonly elapsedMs?: number;
  readonly results?: readonly StandingResultRow[];
}

// The four totals of a standing row as plain numbers.
export interface StandingTotals {
  readonly stars: number;
  readonly levels: number;
  readonly moves: number;
  readonly elapsedMs: number;
}

// One row of a ranked board as a test states it: the rank that the test
// expects and the row of the player.
export type Ranked<TRow> = { readonly rank: number } & TRow;

// Object Mother of the leaderboard data of the tests. It builds domain values
// with the public factories only, and it knows no test double.
export class BoardMother {
  // The level of every row of the board of a level.
  static readonly LEVEL_ID = 'fit-01';

  // The name of player n as text. The tests give each player one name (#230).
  static usernameText(n: number): string {
    return `player${n}`;
  }

  // The username of player n.
  static username(n: number): Username {
    return valueOf(Username.create(BoardMother.usernameText(n)));
  }

  // The totals of a standing row, with no stars and no levels for a row
  // that names none, the moves of a row that names none as 10, and the time
  // of a row that names none as 40 seconds. A row that names no totals has
  // nothing to decompose.
  static standingTotals(row: StandingRow): StandingTotals {
    return {
      stars: row.stars ?? 0,
      levels: row.levels ?? 0,
      moves: row.moves ?? 10,
      elapsedMs: row.elapsedMs ?? 40_000,
    };
  }

  static levelEntry(row: LevelRow): BoardEntry<LevelResult> {
    const { player, ...values } = row;
    return BoardMother.entry(
      player,
      ProgressMother.levelResult({ levelId: BoardMother.LEVEL_ID, ...values }),
    );
  }

  static scoreEntry(row: ScoreRow): BoardEntry<Score> {
    return BoardMother.entry(row.player, valueOf(Score.of(row.score)));
  }

  // The entry of a player in the standings read: the level results that the
  // fold of Standing.of() adds up. A row that names no results decomposes
  // its totals into one result per level, with an equal part of every total
  // for each result and one more for the first results, so the results add
  // up to the totals.
  static standingEntry(row: StandingRow): PlayerResultsEntry {
    const results = row.results ?? decomposedResultsOf(BoardMother.standingTotals(row));
    return {
      userId: UserMother.id(row.player),
      username: BoardMother.username(row.player),
      results: results.map((result, index) => {
        return ProgressMother.levelResult({ levelId: standingLevelId(index), ...result });
      }),
    };
  }

  // Builds the entry of a player through the factory of the domain, so the
  // entry is a BoardEntry value and not a shape that the test invents.
  private static entry<T extends { isBetterThan(other: T): boolean }>(
    player: number,
    result: T,
  ): BoardEntry<T> {
    return BoardEntry.of(UserMother.id(player), BoardMother.username(player), result);
  }
}

// The level of the result at the place index in the list of a standing row.
function standingLevelId(index: number): string {
  return `fit-${String(index + 1).padStart(2, '0')}`;
}

// The results of one player as the totals of the row decompose: one result
// per level, each with an equal part of every total and one more for the
// first totals that do not divide, so the results add up to the totals.
function decomposedResultsOf(totals: StandingTotals): StandingResultRow[] {
  return Array.from({ length: totals.levels }, (_, index) => ({
    stars: partOf(totals.stars, totals.levels, index),
    moves: partOf(totals.moves, totals.levels, index),
    elapsedMs: partOf(totals.elapsedMs, totals.levels, index),
  }));
}

// The part of the result at the place index: the share of the total that
// divides by the count of levels, plus one for each of the first remainder
// places.
function partOf(total: number, count: number, index: number): number {
  return Math.floor(total / count) + (index < total % count ? 1 : 0);
}
