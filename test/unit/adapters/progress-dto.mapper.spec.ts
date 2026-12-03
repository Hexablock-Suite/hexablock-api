import { ProgressDtoMapper } from '../../../src/adapters/http/progress-dto.mapper.js';
import { GameId } from '../../../src/domain/shared/game-id.js';
import { Score } from '../../../src/domain/progress/score.js';
import { UserId } from '../../../src/domain/shared/user-id.js';
import { levelResultOf } from '../../support/level-results.js';
import { testUserId } from '../../support/user-ids.js';
import { valueOf } from '../../support/result.js';

const ADA = valueOf(UserId.from(testUserId(1)));
const LEVEL = { levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 45000 };

// Held cases (#335). The two cases that check the user of the token, one of
// toRequest() and one of toGetRequest(), stay until #331 releases them.
// The case of the broken fields stays for good: its two rows are the only
// checks of PRG-30 (negative moves) and PRG-31 (negative time) in the table
// «Business rules» of docs/architecture/classes.md (#319). No endpoint case
// sends these values.

// The mapper of the border builds the domain values of a request. A use
// case gets them built and never builds one from a loose primitive.
describe('ProgressDtoMapper.toRequest', () => {
  it('should_build_the_domain_values_of_the_sync_when_body_is_valid', () => {
    const request = ProgressDtoMapper.toRequest(
      { gameId: 'hexa-fit', score: 120, results: [LEVEL] },
      ADA,
    );

    if (!request.ok) {
      throw new Error('The mapper must build the request.');
    }
    expect(request.value.userId).toBe(ADA);
    expect(request.value.gameId.equals(valueOf(GameId.of('hexa-fit')))).toBe(true);
    expect(request.value.score?.equals(valueOf(Score.of(120)))).toBe(true);
    expect(request.value.results).toHaveLength(1);
    expect(request.value.results[0]?.equals(levelResultOf(LEVEL))).toBe(true);
  });

  // Stays for good (PRG-30 and PRG-31). The first broken rule of a result
  // gives the one problem of the answer.
  it.each([
    [
      { ...LEVEL, moves: -2, elapsedMs: -3 },
      'moves must be a non-negative integer of at most 2147483647, got -2.',
    ],
    [
      { ...LEVEL, elapsedMs: -3 },
      'elapsedMs must be a non-negative integer of at most 2147483647, got -3.',
    ],
  ])(
    'should_fail_with_the_first_broken_field_when_several_fields_of_a_result_break_their_rules',
    (result, problem) => {
      expect(ProgressDtoMapper.toRequest({ gameId: 'hexa-fit', results: [result] }, ADA)).toEqual({
        ok: false,
        error: [problem],
      });
    },
  );
});

describe('ProgressDtoMapper.toGetRequest', () => {
  it('should_build_the_game_id_of_the_read_when_path_value_is_a_slug', () => {
    const request = ProgressDtoMapper.toGetRequest('hexa-lines', ADA);

    if (!request.ok) {
      throw new Error('The mapper must build the request.');
    }
    expect(request.value.userId).toBe(ADA);
    expect(request.value.gameId.equals(valueOf(GameId.of('hexa-lines')))).toBe(true);
  });
});
