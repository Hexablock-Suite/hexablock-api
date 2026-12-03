import { err, type Result } from '../../domain/shared/result.js';
import type { UserId } from '../../domain/shared/user-id.js';
import type { AuthenticateToken, TokenProblem } from '../auth/authenticate-token.use-case.js';
import type { SessionToken } from '../auth/session-token.js';
import type { UseCase } from '../use-case.js';

// A call of a protected operation, as the border reads it: the session
// token, which can be absent, and the input of the operation, already read.
// An input that the border cannot read is a failed Result, because an
// expected failure is a value (decision 11).
export interface SessionRequest<TInput> {
  readonly token: SessionToken | undefined;
  readonly input: Result<TInput, InvalidInput>;
}

// An input that the border cannot read. It carries a kind, so LoggingAspect
// logs the kind and no value of the client, and the lines that the mapper of
// the border wrote.
export interface InvalidInput {
  readonly kind: 'invalid-input';
  readonly problems: readonly string[];
}

// A call with no session token.
export interface MissingToken {
  readonly kind: 'missing-token';
}

// The failures that SessionAspect gives before the operation runs.
export type SessionFailure = MissingToken | TokenProblem | InvalidInput;

// The shape of the port of a protected operation: its request carries the
// session token, and its error type holds the failures of the session.
export type SessionUseCase<TInput, TValue, TError> = UseCase<
  SessionRequest<TInput>,
  Result<TValue, TError | SessionFailure>
>;

// Builds the request of the wrapped use case from the user of the session
// and the input. The composition root gives one to each SessionAspect.
export type RequestBuilder<TInput, TRequest> = (userId: UserId, input: TInput) => TRequest;

// For a request that names the user. The user of the session goes over the
// input, so a userId in the input cannot win (PRG-04).
export function requestOfSessionUser<TInput extends object>(
  userId: UserId,
  input: TInput,
): TInput & { readonly userId: UserId } {
  return { ...input, userId };
}

// For a request that names no user, such as a leaderboard query.
export function requestAsRead<TInput>(_userId: UserId, input: TInput): TInput {
  return input;
}

// Lets only a call with an active session reach the wrapped use case
// (§3.5, security and authorization; SES-06). It changes the type of the
// request, so it implements UseCase itself and does not extend
// UseCaseAspect. It checks the token first, through the AuthenticateToken
// input port: with no token it gives missing-token, and with a token that
// the port refuses it gives invalid-token. In both cases it does not look at
// the input. With a user, a refused input comes out as it is. With a user and
// a good input, the aspect builds the request and calls the wrapped use case.
// The aspect writes no sentence and no log entry: LoggingAspect wraps it and
// logs each rejected call.
export class SessionAspect<TInput, TRequest, TValue, TError> implements SessionUseCase<
  TInput,
  TValue,
  TError
> {
  constructor(
    private readonly inner: UseCase<TRequest, Result<TValue, TError>>,
    private readonly authenticate: AuthenticateToken,
    private readonly requestOf: RequestBuilder<TInput, TRequest>,
  ) {}

  async execute(request: SessionRequest<TInput>): Promise<Result<TValue, TError | SessionFailure>> {
    const { token, input } = request;
    if (token === undefined) {
      return err({ kind: 'missing-token' });
    }
    const session = await this.authenticate.execute(token);
    if (!session.ok) {
      return session;
    }
    if (!input.ok) {
      return input;
    }
    return this.inner.execute(this.requestOf(session.value, input.value));
  }
}
