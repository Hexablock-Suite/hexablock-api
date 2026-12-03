import type { GameId } from '../../src/domain/shared/game-id.js';
import type { LevelResult } from '../../src/domain/progress/level-result.js';
import { PlayerProgress } from '../../src/domain/progress/player-progress.js';
import { ProgressKey } from '../../src/domain/progress/progress-key.js';
import { Score } from '../../src/domain/progress/score.js';
import type { SyncInstant } from '../../src/domain/progress/sync-instant.js';
import { UserId } from '../../src/domain/shared/user-id.js';
import { valueOf } from './result.js';

// The progress of one player in one game: an optional high score and level
// results.
export interface PlayedProgress {
  readonly userId: string;
  readonly gameId: GameId;
  readonly score?: number;
  readonly results?: readonly LevelResult[];
}

// Builds the PlayerProgress aggregate of one played progress. The aggregate
// records each value at the given instant.
export function progressOf(played: PlayedProgress, at: SyncInstant): PlayerProgress {
  const { userId, gameId, score, results = [] } = played;
  const progress = PlayerProgress.start(ProgressKey.of(valueOf(UserId.from(userId)), gameId), at);
  if (score !== undefined) {
    progress.recordScore(valueOf(Score.of(score)), at);
  }
  for (const result of results) {
    progress.recordLevel(result, at);
  }
  return progress;
}
