import type { GameId } from '../../domain/shared/game-id.js';
import type { UserId } from '../../domain/shared/user-id.js';
import type { GetCurrentUserRequest } from '../auth/get-current-user.use-case.js';
import type { GlobalLeaderboard } from '../leaderboard/get-global-leaderboard.use-case.js';
import type {
  LevelBoardQuery,
  LevelLeaderboard,
  UnknownLevel,
} from '../leaderboard/get-level-leaderboard.use-case.js';
import type { UpdateLevelsError, UpdateLevelsRequest } from '../levels/update-levels.use-case.js';
import type { GetProgressRequest } from '../progress/get-progress.use-case.js';
import type { ProgressProblem } from '../progress/progress-problem.js';
import type { ProgressView } from '../progress/progress-view.js';
import type { SyncProgressRequest } from '../progress/sync-progress.use-case.js';
import type { SessionUseCase } from './session-aspect.js';

// The ports of the protected operations, which the controllers call (#331).
// AppModule binds each one to the token of its use case: SessionAspect checks
// the active session and then calls the use case (SES-06). An input is the
// request of the use case without the user, because the user comes from the
// session (PRG-04). The two leaderboard requests name no user. The input of
// GetCurrentUser is empty, because its request holds only the user (#471).
export type SyncProgressInput = Omit<SyncProgressRequest, 'userId'>;
export type GetProgressInput = Omit<GetProgressRequest, 'userId'>;
export type UpdateLevelsInput = Omit<UpdateLevelsRequest, 'userId'>;
export type GetCurrentUserInput = Omit<GetCurrentUserRequest, 'userId'>;

export type ProtectedSyncProgress = SessionUseCase<
  SyncProgressInput,
  ProgressView,
  ProgressProblem
>;
export type ProtectedGetProgress = SessionUseCase<GetProgressInput, ProgressView, ProgressProblem>;
export type ProtectedGetGlobalLeaderboard = SessionUseCase<GameId, GlobalLeaderboard, never>;
export type ProtectedGetLevelLeaderboard = SessionUseCase<
  LevelBoardQuery,
  LevelLeaderboard,
  UnknownLevel
>;
export type ProtectedUpdateLevels = SessionUseCase<UpdateLevelsInput, void, UpdateLevelsError>;
export type ProtectedGetCurrentUser = SessionUseCase<GetCurrentUserInput, UserId, never>;
