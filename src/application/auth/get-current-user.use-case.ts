import { ok, type Result } from '../../domain/shared/result.js';
import type { UserId } from '../../domain/shared/user-id.js';
import type { UseCase } from '../use-case.js';

// The request of GetCurrentUser. The userId comes from the session:
// SessionAspect puts it in the request (#471).
export interface GetCurrentUserRequest {
  readonly userId: UserId;
}

// Input port of the current user read, GET /auth/me (API-FR-01).
export type GetCurrentUser = UseCase<GetCurrentUserRequest, Result<UserId, never>>;

export const GET_CURRENT_USER = Symbol('GetCurrentUser');

// Gives the user of the session. The operation has no rule and no port of its
// own. It exists so that SessionAspect wraps GET /auth/me as it wraps every
// other protected operation (SES-06, decision 14). The session check of
// AuthenticateToken has already found the stored user, so the use case only
// gives it.
export class GetCurrentUserUseCase implements GetCurrentUser {
  async execute(request: GetCurrentUserRequest): Promise<Result<UserId, never>> {
    return ok(request.userId);
  }
}
