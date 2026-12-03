import { Controller, Get, Inject, NotFoundException, Param } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type {
  ProtectedGetGlobalLeaderboard,
  ProtectedGetLevelLeaderboard,
} from '../../application/aspects/protected-ports.js';
import type { SessionToken } from '../../application/auth/session-token.js';
import { GET_GLOBAL_LEADERBOARD } from '../../application/leaderboard/get-global-leaderboard.use-case.js';
import {
  GET_LEVEL_LEADERBOARD,
  type UnknownLevel,
} from '../../application/leaderboard/get-level-leaderboard.use-case.js';
import { BearerToken } from './bearer-token.js';
import { ErrorDto } from './error.dto.js';
import { LeaderboardDtoMapper } from './leaderboard-dto.mapper.js';
import { GlobalLeaderboardDto, LevelLeaderboardDto } from './leaderboard.dto.js';
import { httpErrorOfSessionFailure, isSessionFailure } from './session-failure.js';
import { UNAUTHORIZED } from './unauthorized.response.js';

// The leaderboards of one gameId (API-FR-03): both global boards, and the
// board of one level. Each route calls its own protected port (#218). Both
// routes need an active session (S3-09): SessionAspect behind each port
// checks the bearer token before it looks at the input (SES-06).
// LeaderboardDtoMapper builds each input and each answer. A path value that
// the mapper rejects becomes a 400, and a level that the definitions do not
// hold becomes a 404 (#146). HttpErrorFilter answers each failure with
// ErrorDto (API-FR-06). A board has no page size (decision of #83).
@ApiTags('leaderboard')
@ApiBearerAuth()
@Controller('leaderboard')
export class LeaderboardController {
  constructor(
    @Inject(GET_GLOBAL_LEADERBOARD)
    private readonly getGlobalLeaderboard: ProtectedGetGlobalLeaderboard,
    @Inject(GET_LEVEL_LEADERBOARD)
    private readonly getLevelLeaderboard: ProtectedGetLevelLeaderboard,
  ) {}

  @Get(':gameId')
  @ApiOkResponse({
    type: GlobalLeaderboardDto,
    description: 'The score board and the standing board of the gameId.',
  })
  @ApiBadRequestResponse({ type: ErrorDto, description: 'The gameId breaks its rule.' })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  async top(
    @Param('gameId') gameId: string,
    @BearerToken() token: SessionToken | undefined,
  ): Promise<GlobalLeaderboardDto> {
    const input = LeaderboardDtoMapper.toGlobalQuery(gameId);
    const result = await this.getGlobalLeaderboard.execute({ token, input });
    // GetGlobalLeaderboard has no expected failure of its own, so each
    // failure comes from the session check or from the input.
    if (!result.ok) {
      throw httpErrorOfSessionFailure(result.error);
    }
    return LeaderboardDtoMapper.toGlobalDto(result.value);
  }

  @Get(':gameId/levels/:levelId')
  @ApiOkResponse({ type: LevelLeaderboardDto, description: 'The board of one level.' })
  @ApiBadRequestResponse({
    type: ErrorDto,
    description: 'The gameId or the levelId breaks its rule.',
  })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  @ApiNotFoundResponse({
    type: ErrorDto,
    description: 'The level definitions do not hold the levelId for the gameId.',
  })
  async topOfLevel(
    @Param('gameId') gameId: string,
    @Param('levelId') levelId: string,
    @BearerToken() token: SessionToken | undefined,
  ): Promise<LevelLeaderboardDto> {
    const input = LeaderboardDtoMapper.toLevelQuery(gameId, levelId);
    const result = await this.getLevelLeaderboard.execute({ token, input });
    if (!result.ok) {
      throw isSessionFailure(result.error)
        ? httpErrorOfSessionFailure(result.error)
        : httpErrorOf(result.error, gameId, levelId);
    }
    return LeaderboardDtoMapper.toLevelDto(result.value);
  }
}

// The one expected failure of the use case, after the session check, is a
// level that the definitions do not hold (#146). LeaderboardDtoMapper writes
// its text, and this function picks the status (#215). A 404 carries its one
// line as the message.
function httpErrorOf(problem: UnknownLevel, gameId: string, levelId: string): Error {
  switch (problem.kind) {
    case 'unknown-level':
      return new NotFoundException(
        LeaderboardDtoMapper.toProblemDetails(problem, gameId, levelId).join(' '),
      );
  }
}
