import { ProgressDtoMapper } from '../../../src/adapters/http/progress-dto.mapper.js';

const LEVEL = { levelId: 'fit-01', stars: 3, moves: 12, elapsedMs: 45000 };

// The only unit tests of an adapter (#337). The two rows of the case below
// are the only checks of PRG-30 (negative moves) and PRG-31 (negative time)
// in the table «Business rules» of docs/architecture/classes.md (#319). No
// endpoint case sends these values.

// The mapper of the border builds the domain values of an input. A use case
// gets them built and never builds one from a loose primitive.
describe('ProgressDtoMapper.toRequest', () => {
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
      expect(ProgressDtoMapper.toRequest({ gameId: 'hexa-fit', results: [result] })).toEqual({
        ok: false,
        error: { kind: 'invalid-input', problems: [problem] },
      });
    },
  );
});
