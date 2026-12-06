import type { LevelResult } from '../../domain/progress/level-result.js';
import type { Score } from '../../domain/progress/score.js';
import type { SyncInstant } from '../../domain/progress/sync-instant.js';
import type { GameId } from '../../domain/shared/game-id.js';

// What the border sees of a progress: both progress use cases return it. Its
// values are the parts that the border shows, and it holds no userId: the
// session aspect puts the user in the request, so the answer of one user
// names its game only (#299).
export interface ProgressView {
  readonly gameId: GameId;
  readonly highScore: Score | null;
  readonly updatedAt: SyncInstant;
  readonly results: readonly LevelResult[];
}
