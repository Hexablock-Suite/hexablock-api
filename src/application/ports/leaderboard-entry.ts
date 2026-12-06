import type { BoardEntry } from '../../domain/progress/ranked-board.js';

// One row of a leaderboard (API-FR-03): the player, the Username of the
// account of the player and the domain value that ranks the player. TResult
// is the LevelResult of the board of one level or the Score of the global
// board of Lines and Merge. The standings of Fit and Sort read the results
// of each player before the fold, so their entries are PlayerResultsEntry
// of the GlobalBoardReader port, not this alias (#330). The Username lets a
// client show a name on the board (#230, option A of hexablock-app#47).
// It is a response type of layer 2 with no rule of its own. Each order lives
// in the value object that TResult names (classes.md decision 2). It is an
// alias of BoardEntry of the domain, the entry that RankedBoard.of() takes,
// so the shape has one declaration (#213). Since #293, BoardEntry is the
// value object class of the domain, and the bound on TResult is its bound:
// the alias names the same bound, because a type alias repeats the bound of
// the type that it aliases.
export type LeaderboardEntry<TResult extends { isBetterThan(other: TResult): boolean }> =
  BoardEntry<TResult>;
