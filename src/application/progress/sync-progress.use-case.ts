import type { GameId } from '../../domain/shared/game-id.js';
import type { LevelResult } from '../../domain/progress/level-result.js';
import { PlayerProgress } from '../../domain/progress/player-progress.js';
import { ProgressKey } from '../../domain/progress/progress-key.js';
import type { Score } from '../../domain/progress/score.js';
import { err, ok, type Result } from '../../domain/shared/result.js';
import type { UserId } from '../../domain/shared/user-id.js';
import type { UseCase } from '../use-case.js';
import type { Clock } from '../ports/clock.js';
import type { LevelFinder } from '../ports/level-repository.js';
import type { ProgressRepository } from '../ports/progress-repository.js';
import type { ProgressProblem } from './progress-problem.js';
import type { ProgressView } from './progress-view.js';

// The request of SyncProgress. SessionAspect puts the userId of the session
// in it (#331). The score is absent for a variant that keeps only level
// results. The mapper of the border builds every other value, so the use case
// builds none from a loose primitive.
export interface SyncProgressRequest {
  readonly userId: UserId;
  readonly gameId: GameId;
  readonly score?: Score;
  readonly results: readonly LevelResult[];
}

// Input port of the progress sync (API-FR-02).
export type SyncProgress = UseCase<SyncProgressRequest, Result<ProgressView, ProgressProblem>>;

export const SYNC_PROGRESS = Symbol('SyncProgress');

// Changes the one progress of the user and the game, or starts it. The key
// of the progress joins the userId and the gameId of the request. It
// records the score and the level results at the Clock instant. The whole
// read, change and save runs under the lock of ProgressRepository.update(),
// so two overlapping syncs of one key run one after the other and lose no
// data (DEF-01, DEF-02). The mapper of the border builds every value, so a
// sync has no broken value to report. The Clock gives a SyncInstant, which
// guards the rule of a valid instant, so the use case checks no instant. A
// guard of the aggregate that throws is a defect of the caller, and a Clock
// that throws is a fault of the server. In both cases the use case throws
// and saves nothing (decision 11). When the repository knows no user with
// the userId, the sync fails with unknown-user and saves nothing (#137).
// Before the lock, the use case checks each result against its level
// (DS-6, #135): it reads the levels of all results in one call of
// LevelRepository.findFor() (#217). It holds only the LevelFinder role of
// that port (decision 23, #193). Then it pairs each result with its
// level through LevelResult.isPlayOf(), in the order of the request, so the
// API must hold a valid level of the result, and LevelResult.isWithinStarsOf()
// checks that the result carries no more stars than the level has star
// thresholds (#290). A broken rule returns its
// problem and saves nothing. The levels are other aggregates, so the use
// case reads them and changes none. The use case returns the read view of
// the saved progress, not the aggregate (decision 12, #299): the view holds
// the parts that the border shows, and the use case reads them from the
// peer reads of the aggregate.
export class SyncProgressUseCase implements SyncProgress {
  constructor(
    private readonly progress: ProgressRepository,
    private readonly levels: LevelFinder,
    private readonly clock: Clock,
  ) {}

  async execute(request: SyncProgressRequest): Promise<Result<ProgressView, ProgressProblem>> {
    const { score, results } = request;
    const key = ProgressKey.of(request.userId, request.gameId);
    const levelProblem = await this.levelProblemOf(request.gameId, results);
    if (levelProblem !== undefined) {
      return err(levelProblem);
    }
    const saved = await this.progress.update(key, (stored) => {
      // The use case reads the Clock under the lock, so the instants follow
      // the order of the saves. The aggregate keeps updatedAt from moving
      // back in any case.
      const at = this.clock.now();
      const progress = stored ?? PlayerProgress.start(key, at);
      if (score !== undefined) {
        progress.recordScore(score, at);
      }
      for (const result of results) {
        progress.recordLevel(result, at);
      }
      return progress;
    });
    if (!saved.ok) {
      return err({ kind: saved.error });
    }
    // The saved progress gives its parts through the peer reads, so the
    // aggregate stays closed (decision 15).
    const savedProgress = saved.value;
    return ok({
      gameId: request.gameId,
      highScore: savedProgress.highScore(),
      updatedAt: savedProgress.syncedAt(),
      results: savedProgress.results(),
    });
  }

  // The first result, in the order of the request, that has no valid level
  // or carries more stars than its level allows, or undefined. A sync with
  // no result reads no level, so Lines and Merge need none. findFor() gives
  // the valid levels of the gameId that the results name, in one read, and
  // no level for an absent row or a broken row (#147, #171, #217). The
  // domain gives no levelId of a result, so the result pairs itself with its
  // level through isPlayOf() (#290).
  private async levelProblemOf(
    gameId: GameId,
    results: readonly LevelResult[],
  ): Promise<ProgressProblem | undefined> {
    if (results.length === 0) {
      return undefined;
    }
    const held = await this.levels.findFor(gameId, results);
    for (const result of results) {
      const level = held.find((candidate) => result.isPlayOf(gameId, candidate));
      if (level === undefined) {
        return { kind: 'unknown-level', result };
      }
      if (!result.isWithinStarsOf(level)) {
        return { kind: 'too-many-stars', result, most: level.mostStars() };
      }
    }
    return undefined;
  }
}
