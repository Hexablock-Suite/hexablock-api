import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type {
  ProtectedGetProgress,
  ProtectedSyncProgress,
} from '../../application/aspects/protected-ports.js';
import type { SessionToken } from '../../application/auth/session-token.js';
import { GET_PROGRESS } from '../../application/progress/get-progress.use-case.js';
import type { ProgressProblem } from '../../application/progress/progress-problem.js';
import { SYNC_PROGRESS } from '../../application/progress/sync-progress.use-case.js';
import { BearerToken } from './bearer-token.js';
import { ErrorDto } from './error.dto.js';
import { ProgressDtoMapper } from './progress-dto.mapper.js';
import { ProgressDto, SyncProgressDto } from './progress.dto.js';
import { httpErrorOfSessionFailure, isSessionFailure } from './session-failure.js';
import { UNAUTHORIZED } from './unauthorized.response.js';

// Progress sync and read, one entry per user and gameId (API-FR-02). Both
// routes call a protected port: the controller reads the bearer token, and
// ProgressDtoMapper reads the input. SessionAspect behind the port checks the
// session before it looks at the input, and it takes the user from the
// session (SES-06, PRG-04). The controller calls the port also with an input
// that the mapper refused. A failed Result becomes an HttpException, and
// HttpErrorFilter answers it with ErrorDto (API-FR-06).
@ApiTags('progress')
@ApiBearerAuth()
@Controller('progress')
export class ProgressController {
  constructor(
    @Inject(SYNC_PROGRESS) private readonly syncProgress: ProtectedSyncProgress,
    @Inject(GET_PROGRESS) private readonly getProgress: ProtectedGetProgress,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ProgressDto, description: 'The progress entry after the sync.' })
  @ApiBadRequestResponse({
    type: ErrorDto,
    description:
      'A field is missing or breaks its rule, the API holds no level of a result, or a result carries more stars than its level has star thresholds.',
  })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  async sync(
    @Body() body: SyncProgressDto,
    @BearerToken() token: SessionToken | undefined,
  ): Promise<ProgressDto> {
    const input = ProgressDtoMapper.toRequest(body);
    const result = await this.syncProgress.execute({ token, input });
    if (!result.ok) {
      // A request with no body has a refused input, so only a failure of the
      // operation reads the gameId of the body.
      throw isSessionFailure(result.error)
        ? httpErrorOfSessionFailure(result.error)
        : httpErrorOf(result.error, body.gameId);
    }
    return ProgressDtoMapper.toDto(result.value);
  }

  @Get(':gameId')
  @ApiOkResponse({ type: ProgressDto, description: 'The progress entry of the gameId.' })
  @ApiBadRequestResponse({ type: ErrorDto, description: 'The gameId breaks its rule.' })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  @ApiNotFoundResponse({ type: ErrorDto, description: 'The user has no progress for the gameId.' })
  async read(
    @Param('gameId') gameId: string,
    @BearerToken() token: SessionToken | undefined,
  ): Promise<ProgressDto> {
    const input = ProgressDtoMapper.toGetRequest(gameId);
    const result = await this.getProgress.execute({ token, input });
    if (!result.ok) {
      throw isSessionFailure(result.error)
        ? httpErrorOfSessionFailure(result.error)
        : httpErrorOf(result.error, gameId);
    }
    return ProgressDtoMapper.toDto(result.value);
  }
}

// The failures of the progress use cases, after the session check: a missing
// progress, a user that went after the session check, or a result that its
// level does not admit (#135). ProgressDtoMapper writes the text of each
// failure, and this function picks the status (#215). The gone user gets the
// 401 of a bad token (#137). A 404
// and a 401 carry their one line as the message. A result of the wrong
// level breaks the body, not the route, so it answers 400 with one detail,
// as a broken value does.
function httpErrorOf(problem: ProgressProblem, gameId: string): Error {
  const lines = ProgressDtoMapper.toProblemDetails(problem, gameId);
  switch (problem.kind) {
    case 'progress-not-found':
      return new NotFoundException(lines.join(' '));
    case 'unknown-user':
      return new UnauthorizedException(lines.join(' '));
    case 'unknown-level':
    case 'too-many-stars':
      return new BadRequestException(lines);
  }
}
