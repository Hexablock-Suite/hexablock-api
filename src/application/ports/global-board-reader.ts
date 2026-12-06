import type { GameId } from '../../domain/shared/game-id.js';
import type { LevelResult } from '../../domain/progress/level-result.js';
import type { Score } from '../../domain/progress/score.js';
import type { UserId } from '../../domain/shared/user-id.js';
import type { Username } from '../../domain/shared/username.js';
import type { LeaderboardEntry } from './leaderboard-entry.js';

// One entry of the standings read (S3-03): the player, the Username of the
// account of the player and the level results of the player in the game.
// The results rank no row by themselves, so this entry is no BoardEntry:
// Standing.of() adds them up first, and the fold leaves the player out when
// the results are none (#330).
export interface PlayerResultsEntry {
  readonly userId: UserId;
  readonly username: Username;
  readonly results: readonly LevelResult[];
}

// Port. It reads the rows of the two global boards of one game (API-FR-03).
// It only filters. The domain ranks each board: the fold of Standing.of()
// adds the results of each player up, RankedBoard.of() ranks the board with
// the comparison of the value object of the board, and the use case orders
// nothing (classes.md decision 2). It names no table and no library type.
// The board of one level has its own port, LevelBoardReader, so no client
// depends on a read that it does not use (#218).
export interface GlobalBoardReader {
  // The global board of Lines and Merge: the high score of each player of the
  // game who has one.
  highScores(gameId: GameId): Promise<LeaderboardEntry<Score>[]>;

  // The global board of Fit and Sort: the level results of each player of the
  // game (S3-03). Standing.of() adds them up, so no entry carries a total.
  standings(gameId: GameId): Promise<PlayerResultsEntry[]>;
}

// Nest injection token for the GlobalBoardReader port.
export const GLOBAL_BOARD_READER = Symbol('GlobalBoardReader');
