import {
  INCOMING_ID_BOUNDS,
  elapsedTimeFrom,
  gameIdFrom,
  levelIdFrom,
  movesFrom,
  MOST_ELAPSED_MS,
  MOST_MOVES,
  MOST_STARS,
  scoreFrom,
  starsFrom,
} from '../../../src/adapters/http/progress-values.js';
import { GameId } from '../../../src/domain/progress/game-id.js';
import { ElapsedTime } from '../../../src/domain/progress/elapsed-time.js';
import { LevelId } from '../../../src/domain/progress/level-id.js';
import { Moves } from '../../../src/domain/progress/moves.js';
import { Score } from '../../../src/domain/progress/score.js';
import { Stars } from '../../../src/domain/progress/stars.js';
import { valueOf } from '../../support/result.js';

// #179: the bounds of a value that a client sends live at the HTTP border,
// because they exist only for the Postgres columns. The domain builds a
// stored row with of(), which keeps no incoming bound. Each builder returns
// the text of its rule, and test/progress-bounds.e2e-spec.ts and
// test/progress-path-bounds.e2e-spec.ts pin the same texts on the wire.

const gameId = (value: string): GameId => valueOf(GameId.of(value));
const levelId = (value: string): LevelId => valueOf(LevelId.of(value));
const stars = (value: number): Stars => valueOf(Stars.of(value));
const moves = (value: number): Moves => valueOf(Moves.of(value));
const elapsedTime = (value: number): ElapsedTime => valueOf(ElapsedTime.ofMs(value));
const score = (value: number): Score => valueOf(Score.of(value));

describe('gameIdFrom', () => {
  it.each(['a'.repeat(65), 'a'.repeat(200), 'Lines', '', 'fit\u0000'])(
    'should_give_the_text_of_the_rule_when_an_incoming_game_id_is_too_long_or_not_a_slug',
    (bad) => {
      expect(gameIdFrom(bad)).toEqual({
        ok: false,
        error: `gameId must be a lowercase slug of 1 to 64 characters, got ${JSON.stringify(bad)}.`,
      });
    },
  );

  it.each(['hexa-fit', 'a'.repeat(64)])(
    'should_build_the_game_id_when_an_incoming_slug_has_at_most_64_characters',
    (value) => {
      expect(valueOf(gameIdFrom(value)).equals(gameId(value))).toBe(true);
    },
  );
});

describe('levelIdFrom', () => {
  it.each([
    'f'.repeat(65),
    'f'.repeat(10_000),
    'fi\u0000t',
    'fit\n01',
    'fit\u001f',
    '\u007ffit',
    '  ',
  ])(
    'should_give_the_text_of_the_rule_when_an_incoming_level_id_is_too_long_or_holds_a_control_character',
    (bad) => {
      expect(levelIdFrom(bad)).toEqual({
        ok: false,
        error:
          'levelId must be a non-blank string of 1 to 64 characters with no control character.',
      });
    },
  );

  // A character is one code point, so an emoji counts once.
  it.each(['fit-01', 'f'.repeat(64), '😀'.repeat(64), 'nivel ñ 01'])(
    'should_build_the_level_id_when_an_incoming_id_has_at_most_64_characters_and_no_control_character',
    (value) => {
      expect(valueOf(levelIdFrom(value)).equals(levelId(value))).toBe(true);
    },
  );
});

describe('starsFrom', () => {
  it.each([
    2_147_483_648,
    3_000_000_000,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    2 ** 53,
    -(2 ** 53),
  ])(
    'should_give_the_text_of_the_rule_when_the_stars_of_a_play_exceed_the_column_or_break_the_rule',
    (bad) => {
      expect(starsFrom(bad)).toEqual({
        ok: false,
        error: `stars must be a non-negative integer of at most 2147483647, got ${String(bad)}.`,
      });
    },
  );

  it.each(['3', undefined, null])(
    'should_give_the_text_of_the_rule_when_the_stars_of_a_play_are_not_a_number',
    (bad) => {
      expect(starsFrom(bad as unknown as number)).toEqual({
        ok: false,
        error: `stars must be a non-negative integer of at most 2147483647, got ${String(bad)}.`,
      });
    },
  );

  it.each([0, 3, 2_147_483_647])(
    'should_build_the_stars_when_the_stars_of_a_play_fit_the_column',
    (value) => {
      expect(valueOf(starsFrom(value)).equals(stars(value))).toBe(true);
    },
  );
});

describe('movesFrom', () => {
  it.each([
    2_147_483_648,
    3_000_000_000,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    2 ** 53,
    -(2 ** 53),
  ])(
    'should_give_the_text_of_the_rule_when_the_moves_of_a_play_exceed_the_column_or_break_the_rule',
    (bad) => {
      expect(movesFrom(bad)).toEqual({
        ok: false,
        error: `moves must be a non-negative integer of at most 2147483647, got ${String(bad)}.`,
      });
    },
  );

  it.each(['3', undefined, null])(
    'should_give_the_text_of_the_rule_when_the_moves_of_a_play_are_not_a_number',
    (bad) => {
      expect(movesFrom(bad as unknown as number)).toEqual({
        ok: false,
        error: `moves must be a non-negative integer of at most 2147483647, got ${String(bad)}.`,
      });
    },
  );

  it.each([0, 12, 2_147_483_647])(
    'should_build_the_moves_when_the_moves_of_a_play_fit_the_column',
    (value) => {
      expect(valueOf(movesFrom(value)).equals(moves(value))).toBe(true);
    },
  );
});

describe('elapsedTimeFrom', () => {
  it.each([
    2_147_483_648,
    3_000_000_000,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    2 ** 53,
    -(2 ** 53),
  ])(
    'should_give_the_text_of_the_rule_when_the_time_of_a_play_exceeds_the_column_or_breaks_the_rule',
    (bad) => {
      expect(elapsedTimeFrom(bad)).toEqual({
        ok: false,
        error: `elapsedMs must be a non-negative integer of at most 2147483647, got ${String(bad)}.`,
      });
    },
  );

  it.each(['3', undefined, null])(
    'should_give_the_text_of_the_rule_when_the_time_of_a_play_is_not_a_number',
    (bad) => {
      expect(elapsedTimeFrom(bad as unknown as number)).toEqual({
        ok: false,
        error: `elapsedMs must be a non-negative integer of at most 2147483647, got ${String(bad)}.`,
      });
    },
  );

  it.each([0, 45_000, 2_147_483_647])(
    'should_build_the_time_when_the_time_of_a_play_fits_the_column',
    (value) => {
      expect(valueOf(elapsedTimeFrom(value)).equals(elapsedTime(value))).toBe(true);
    },
  );
});

// The high score of a sync body has no column bound of its own: the border
// writes only the rule of a non-negative integer, and the stored high score
// runs the same rule again (DrizzleProgressRepository).
describe('scoreFrom', () => {
  it.each([
    -1,
    2.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    2 ** 53,
    -(2 ** 53),
  ])(
    'should_give_the_text_of_the_rule_when_the_score_breaks_the_rule_of_a_non_negative_integer',
    (bad) => {
      expect(scoreFrom(bad)).toEqual({
        ok: false,
        error: `score must be a non-negative integer, got ${String(bad)}.`,
      });
    },
  );

  it.each([
    [undefined, 'undefined'],
    [null, 'null'],
    ['120', '120'],
    [true, 'true'],
    [{}, '[object Object]'],
  ])('should_give_the_text_of_the_rule_when_the_score_is_not_a_number', (bad, text) => {
    expect(scoreFrom(bad as unknown as number)).toEqual({
      ok: false,
      error: `score must be a non-negative integer, got ${text}.`,
    });
  });

  it.each([0, 1, 120, Number.MAX_SAFE_INTEGER])(
    'should_build_the_score_when_the_score_of_a_play_is_a_non_negative_integer',
    (value) => {
      expect(valueOf(scoreFrom(value)).equals(score(value))).toBe(true);
    },
  );

  // -0 is a non-negative integer: -0 < 0 is false. It counts as a zero score.
  it('should_build_a_zero_score_when_the_score_of_a_play_is_negative_zero', () => {
    expect(valueOf(scoreFrom(-0)).equals(score(0))).toBe(true);
  });
});

// The DTOs publish the bounds as the OpenAPI limits, and the texts of the
// rules name them, so the numbers have one home here.
describe('the bounds of an incoming value', () => {
  it('should_publish_the_column_bounds_when_the_dtos_build_the_openapi_limits', () => {
    expect(INCOMING_ID_BOUNDS).toEqual({ min: 1, max: 64 });
    expect(MOST_STARS).toBe(2_147_483_647);
    expect(MOST_MOVES).toBe(2_147_483_647);
    expect(MOST_ELAPSED_MS).toBe(2_147_483_647);
  });
});
