import type { PlayerProgress } from '../../domain/progress/player-progress.js';
import type { GameId } from '../../domain/shared/game-id.js';
import type { GlobalLeaderboard } from '../leaderboard/get-global-leaderboard.use-case.js';
import type {
  LevelBoardQuery,
  LevelLeaderboard,
  UnknownLevel,
} from '../leaderboard/get-level-leaderboard.use-case.js';
import type { UpdateLevelsError, UpdateLevelsRequest } from '../levels/update-levels.use-case.js';
import type { GetProgressRequest } from '../progress/get-progress.use-case.js';
import type { ProgressProblem } from '../progress/progress-problem.js';
import type { SyncProgressRequest } from '../progress/sync-progress.use-case.js';
import type { SessionUseCase } from './session-aspect.js';

// The ports of the protected operations, which the controllers call (#331).
// AppModule binds each one to the token of its use case: SessionAspect checks
// the active session and then calls the use case (SES-06). An input is the
// request of the use case without the user, because the user comes from the
// session (PRG-04). The two leaderboard requests name no user.
export type SyncProgressInput = Omit<SyncProgressRequest, 'userId'>;
export type GetProgressInput = Omit<GetProgressRequest, 'userId'>;
export type UpdateLevelsInput = Omit<UpdateLevelsRequest, 'userId'>;

export type ProtectedSyncProgress = SessionUseCase<
  SyncProgressInput,
  PlayerProgress,
  ProgressProblem
>;
export type ProtectedGetProgress = SessionUseCase<
  GetProgressInput,
  PlayerProgress,
  ProgressProblem
>;
export type ProtectedGetGlobalLeaderboard = SessionUseCase<GameId, GlobalLeaderboard, never>;
export type ProtectedGetLevelLeaderboard = SessionUseCase<
  LevelBoardQuery,
  LevelLeaderboard,
  UnknownLevel
>;
export type ProtectedUpdateLevels = SessionUseCase<UpdateLevelsInput, void, UpdateLevelsError>;
