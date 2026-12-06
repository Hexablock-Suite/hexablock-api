import { BadRequestException, type HttpException, UnauthorizedException } from '@nestjs/common';
import type { InvalidInput, SessionFailure } from '../../application/aspects/session-aspect.js';
import { err, type Result } from '../../domain/shared/result.js';

// The border side of the failures that SessionAspect gives before a
// protected operation runs. A mapper builds the failure of an input, and a
// controller turns each failure into its answer.

// The failure of an input that a mapper cannot read: the lines of its 400.
export function invalidInput(problems: readonly string[]): Result<never, InvalidInput> {
  return err({ kind: 'invalid-input', problems });
}

// The compiler asks for one entry for each kind of a SessionFailure.
const SESSION_FAILURE_KINDS: Record<SessionFailure['kind'], true> = {
  'missing-token': true,
  'invalid-token': true,
  'invalid-input': true,
};

export function isSessionFailure(problem: { readonly kind: string }): problem is SessionFailure {
  return Object.hasOwn(SESSION_FAILURE_KINDS, problem.kind);
}

// The sentence of a refused token: the 401 of a refused token and the line
// of a gone user share it, so the two answers never drift apart (#137, #365).
export const REFUSED_TOKEN_MESSAGE = 'Invalid or expired token';

// A missing or refused token is a 401, and a refused input is a 400 with its
// lines. HttpErrorFilter answers both with ErrorDto (API-FR-06).
export function httpErrorOfSessionFailure(problem: SessionFailure): HttpException {
  switch (problem.kind) {
    case 'missing-token':
      return new UnauthorizedException('Missing bearer token');
    case 'invalid-token':
      return new UnauthorizedException(REFUSED_TOKEN_MESSAGE);
    case 'invalid-input':
      return new BadRequestException(problem.problems);
  }
}
