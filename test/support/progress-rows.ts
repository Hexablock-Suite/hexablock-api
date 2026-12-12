import type {
  LevelResultRow,
  ProgressRow,
} from '../../src/adapters/persistence/progress-row.mapper.js';
import type { LevelResultValues } from '../../src/adapters/received.js';
import { testUserId } from './user-ids.js';

// The rows of one progress, as the progress store keeps them: the progress
// row and its level_results rows.
export interface ProgressRows {
  readonly progress: ProgressRow;
  readonly levelResults: readonly LevelResultRow[];
}

// The values of the rows of one progress as a test names them.
export interface ProgressRowValues {
  readonly gameId: string;
  readonly highScore: number | null;
  readonly updatedAt: Date;
  readonly results: readonly LevelResultValues[];
}

// The rows of a progress of user n. A row can hold a value that breaks its
// rule, as a manual change of the database can leave it.
export function progressRowsOf(user: number, values: ProgressRowValues): ProgressRows {
  const { gameId, highScore, updatedAt, results } = values;
  const userId = testUserId(user);
  return {
    progress: { userId, gameId, highScore, updatedAt },
    levelResults: results.map((result) => ({ userId, gameId, ...result })),
  };
}
