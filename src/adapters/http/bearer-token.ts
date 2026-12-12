import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { SessionToken } from '../../application/auth/session-token.js';

// RFC 7235: the scheme name is case-insensitive, so the reader compares it
// in lower case.
const BEARER_PREFIX = 'bearer ';

interface RequestHeaders {
  readonly headers: Record<string, string | string[] | undefined>;
}

// Gives a controller the session token of the Authorization header, or
// undefined when the request has none (API-FR-01). It only reads the token:
// SessionAspect checks it through the port of each protected operation, GET
// /auth/me too (decision 14, #471). It is a custom decorator, so the OpenAPI
// document gets no header parameter.
export const BearerToken = createParamDecorator(
  (_data: unknown, context: ExecutionContext): SessionToken | undefined =>
    bearerTokenOf(context.switchToHttp().getRequest<RequestHeaders>().headers.authorization),
);

// The token after "Bearer" in any letter case and one or more spaces
// (RFC 7235, section 2.1), or undefined when the header has no bearer token.
function bearerTokenOf(header: string | string[] | undefined): SessionToken | undefined {
  if (
    typeof header !== 'string' ||
    header.slice(0, BEARER_PREFIX.length).toLowerCase() !== BEARER_PREFIX
  ) {
    return undefined;
  }
  const token = header.slice(BEARER_PREFIX.length).trim();
  return token.length > 0 ? token : undefined;
}
