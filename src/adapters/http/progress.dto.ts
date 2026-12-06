import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GAME_ID_CHARACTERS } from '../../domain/shared/game-id.js';
import { INCOMING_ID_BOUNDS, MOST_ELAPSED_MS, MOST_MOVES, MOST_STARS } from './progress-values.js';
import { receiveValueOf } from '../received.js';

// The id characters of the domain, as one pattern for the schema of the
// request body. The domain delivers the characters, and this module writes
// only the anchors around them. GameId.of() checks the same characters
// (#365, decision 17).
const GAME_ID_PATTERN = `^${receiveValueOf(GAME_ID_CHARACTERS)}$`;

// The result of one level (DS-5). The limits of a sync live in
// progress-values.ts of the HTTP adapter (#135, #179).
export class LevelResultDto {
  @ApiProperty({
    example: 'fit-01',
    minLength: INCOMING_ID_BOUNDS.min,
    maxLength: INCOMING_ID_BOUNDS.max,
    description: 'A non-blank text with no control character (U+0000 to U+001F, U+007F).',
  })
  readonly levelId!: string;

  @ApiProperty({
    example: 3,
    minimum: 0,
    maximum: MOST_STARS,
    description: 'A non-negative integer that fits the integer column of the store.',
  })
  readonly stars!: number;

  @ApiProperty({
    example: 12,
    minimum: 0,
    maximum: MOST_MOVES,
    description: 'A non-negative integer that fits the integer column of the store.',
  })
  readonly moves!: number;

  @ApiProperty({
    example: 45000,
    minimum: 0,
    maximum: MOST_ELAPSED_MS,
    description: `A non-negative integer of at most ${MOST_ELAPSED_MS}, the same largest value as the stars and the moves.`,
  })
  readonly elapsedMs!: number;
}

// The body of POST /progress (API-FR-02). The user comes from the bearer
// token, so the body has no userId.
export class SyncProgressDto {
  @ApiProperty({
    example: 'hexa-lines',
    pattern: GAME_ID_PATTERN,
    minLength: INCOMING_ID_BOUNDS.min,
    maxLength: INCOMING_ID_BOUNDS.max,
    description: 'The game variant. Required.',
  })
  readonly gameId!: string;

  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    example: 120,
    minimum: 0,
    description: 'The score of the game. The API keeps the highest one.',
  })
  readonly score?: number | null;

  @ApiPropertyOptional({
    type: [LevelResultDto],
    description:
      'Level results. For each levelId the better result stays: more stars, then fewer moves, then less time; on a full tie the stored result stays.',
  })
  readonly results?: LevelResultDto[];
}

// The one progress entry of a user for one gameId (API-FR-02).
export class ProgressDto {
  @ApiProperty({ example: 'hexa-lines' })
  readonly gameId!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 120,
    description: 'The highest score, or null when no sync sent a score.',
  })
  readonly highScore!: number | null;

  @ApiProperty({ format: 'date-time', example: '2026-11-06T10:00:00.000Z' })
  readonly updatedAt!: string;

  @ApiProperty({ type: [LevelResultDto] })
  readonly results!: LevelResultDto[];
}
