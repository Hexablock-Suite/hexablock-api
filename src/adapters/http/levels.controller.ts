import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { ProtectedUpdateLevels } from '../../application/aspects/protected-ports.js';
import type { SessionToken } from '../../application/auth/session-token.js';
import { GET_LEVELS, type GetLevels } from '../../application/levels/get-levels.use-case.js';
import {
  UPDATE_LEVELS,
  type UpdateLevelsError,
} from '../../application/levels/update-levels.use-case.js';
import type { LevelProblem } from '../../domain/level/level-problem.js';
import { valueOrThrow } from '../../domain/shared/result.js';
import { BearerToken } from './bearer-token.js';
import { ErrorDto } from './error.dto.js';
import { LevelDtoMapper } from './level-dto.mapper.js';
import { LevelsDto } from './level.dto.js';
import { httpErrorOfSessionFailure, isSessionFailure } from './session-failure.js';
import { UNAUTHORIZED } from './unauthorized.response.js';

// Each code of LevelProblem, and whether the 400 answer of PUT /v1/levels
// names it. The 18 client codes come first, in the order of that answer and
// of docs/level-format.md (#223). A part code never reaches a client: the
// section gives the code of its field in its place. The record type makes the
// compiler reject a new code of LevelProblem until it has its entry here, so
// the 400 description cannot miss it (#470).
const PUBLISHED_CODES: Readonly<Record<LevelProblem, boolean>> = {
  'invalid-order': true,
  'invalid-version': true,
  'invalid-topology': true,
  'game-without-levels': true,
  'unknown-topology': true,
  'invalid-section': true,
  'invalid-figure': true,
  'invalid-pieces': true,
  'invalid-witness': true,
  'invalid-stars': true,
  'unequal-area': true,
  'inexact-witness': true,
  'invalid-radius': true,
  'invalid-goals': true,
  'invalid-source': true,
  'older-version': true,
  'changed-content': true,
  'repeated-level': true,
  'invalid-coordinate': false,
  'invalid-rotation': false,
  'invalid-piece': false,
  'invalid-piece-id': false,
  'invalid-placement': false,
  'invalid-star-threshold': false,
  'invalid-seed': false,
  'invalid-color': false,
};

// The client codes, in the order of the record.
const CLIENT_CODES = Object.entries(PUBLISHED_CODES)
  .filter(([, published]) => published)
  .map(([code]) => code);

// The codes as one fragment of the 400 description: each code in backticks,
// all the codes but the last separated by commas and the last two joined
// by `or`, however many client codes the record holds.
const QUOTED_CODES = CLIENT_CODES.map((code) => `\`${code}\``);
const LEVEL_PROBLEM_FRAGMENT =
  QUOTED_CODES.slice(0, -1).join(', ') + ' or ' + QUOTED_CODES[QUOTED_CODES.length - 1];

// The level definitions of Fit and Sort (API-FR-04). The read needs no
// session (SES-11), and one call gives every level. A stored level that
// breaks a rule hides no other level: the read names it in unavailable
// (#147). The update calls a protected port: SessionAspect behind it checks
// the bearer token (SES-06). Only an account in the list of level editors of
// the configuration may update, with no roles (Q4, #145): AuthorizationAspect
// checks the user of the session inside the port (#180). The update is an
// idempotent batch, so a retry of the same batch is safe (S3-10).
// LevelDtoMapper builds the input and the answer. A body that the mapper
// rejects becomes a 400 for any signed-in account, because SessionAspect
// gives that failure before AuthorizationAspect runs (option A of
// 2026-11-28). A failed Result of kind not-a-level-editor becomes a 403, and
// one of kind invalid-levels a 400. HttpErrorFilter answers each one with
// ErrorDto (API-FR-06). Each detail of a 400 of invalid-levels names one
// level by its gameId and its levelId.
@ApiTags('levels')
@Controller('levels')
export class LevelsController {
  constructor(
    @Inject(GET_LEVELS) private readonly getLevels: GetLevels,
    @Inject(UPDATE_LEVELS) private readonly updateLevels: ProtectedUpdateLevels,
  ) {}

  @Get()
  @ApiOkResponse({
    type: LevelsDto,
    description:
      'Every stored level, by gameId and levelId. A stored level that breaks a rule is not in levels: unavailable names it with the code of its rule.',
  })
  async list(): Promise<LevelsDto> {
    const result = await this.getLevels.execute();
    // GetLevels has no expected failure: its error type is never, so the
    // compiler proves that the defect cannot be built.
    const levels = valueOrThrow(result, (impossible: never) => impossible);
    return LevelDtoMapper.toLevelsDto(levels);
  }

  @Put()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiNoContentResponse({
    description:
      'Every level of the batch is saved. A level replaces a stored level that breaks a rule. The body is empty.',
  })
  @ApiBadRequestResponse({
    type: ErrorDto,
    description: `The body has the wrong shape, or a level breaks a rule: a value of the common part, its section, A5, a lower version than the stored one, or a gameId with no level files. Over a stored level that breaks a rule, a lower version than its stored version is rejected too, when that stored version is valid. A level that keeps the version of the stored copy with other content is rejected with \`changed-content\`, so an equal version is accepted only when it repeats the stored content. A level key that comes twice in the batch is rejected with \`repeated-level\`, and no level of the batch is saved then. Each detail names one level by its gameId and levelId. The detail of a level problem ends with its code: ${LEVEL_PROBLEM_FRAGMENT}, as docs/level-format.md lists them. A level problem saves no level of the batch, except a lower version, which saves the other levels.`,
  })
  @ApiUnauthorizedResponse(UNAUTHORIZED)
  @ApiForbiddenResponse({
    type: ErrorDto,
    description:
      'The account of the token is not in the list of level editors of the configuration. An empty or unset list lets no account update. No level is saved.',
  })
  async update(
    @Body() body: LevelsDto,
    @BearerToken() token: SessionToken | undefined,
  ): Promise<void> {
    const input = LevelDtoMapper.toRequest(body);
    const result = await this.updateLevels.execute({ token, input });
    if (!result.ok) {
      throw isSessionFailure(result.error)
        ? httpErrorOfSessionFailure(result.error)
        : updateErrorOf(result.error);
    }
  }
}

// Each expected failure of the update has its own status. The 403 keeps the
// message of #145, so a client sees the same answer as before #180.
function updateErrorOf(problem: UpdateLevelsError): Error {
  switch (problem.kind) {
    case 'not-a-level-editor':
      return new ForbiddenException('This account may not update levels');
    case 'invalid-levels':
      return new BadRequestException(LevelDtoMapper.toDetails(problem.problems));
  }
}
