import type { UserId } from '../../domain/shared/user-id.js';

// The problem of an account outside the list of level editors (#145).
// AuthorizationAspect gives it before UpdateLevels runs (#180). It carries a
// kind, so LoggingAspect can log it, and the UserId of the rejected account
// (#295), which only the adapter of the log port opens.
export type NotALevelEditor = {
  readonly kind: 'not-a-level-editor';
  readonly userId: UserId;
};
