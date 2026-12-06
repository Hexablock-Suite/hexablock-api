import type { GameId } from '../../domain/shared/game-id.js';
import { ProgressKey } from '../../domain/progress/progress-key.js';
import { err, ok, type Result } from '../../domain/shared/result.js';
import type { UserId } from '../../domain/shared/user-id.js';
import type { UseCase } from '../use-case.js';
import type { ProgressRepository } from '../ports/progress-repository.js';
import type { ProgressProblem } from './progress-problem.js';
import type { ProgressView } from './progress-view.js';

// The request of GetProgress. The userId comes from the session:
// SessionAspect puts it in the request (#331). The mapper of the border builds
// the GameId.
export interface GetProgressRequest {
  readonly userId: UserId;
  readonly gameId: GameId;
}

// Input port of the progress read per gameId (API-FR-02).
export type GetProgress = UseCase<GetProgressRequest, Result<ProgressView, ProgressProblem>>;

export const GET_PROGRESS = Symbol('GetProgress');

// Finds the one progress of the user and the game. The key of the progress
// joins the two values of the request. The use case returns the read view of
// the stored progress, not the aggregate (decision 12, #299): the view holds
// the parts that the border shows, and the use case reads them from the peer
// reads of the aggregate, so the aggregate stays closed (decision 15).
export class GetProgressUseCase implements GetProgress {
  constructor(private readonly progress: ProgressRepository) {}

  async execute(request: GetProgressRequest): Promise<Result<ProgressView, ProgressProblem>> {
    const key = ProgressKey.of(request.userId, request.gameId);
    const stored = await this.progress.find(key);
    if (stored === null) {
      return err({ kind: 'progress-not-found' });
    }
    return ok({
      gameId: request.gameId,
      highScore: stored.highScore(),
      updatedAt: stored.syncedAt(),
      results: stored.results(),
    });
  }
}
