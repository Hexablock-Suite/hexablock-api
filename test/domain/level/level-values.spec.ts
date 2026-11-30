import { LevelOrder } from '../../../src/domain/level/level-order.js';
import { LevelVersion } from '../../../src/domain/level/level-version.js';
import { TopologyId } from '../../../src/domain/level/topology-id.js';
import { deliveredBy } from '../../support/recording-receiver.js';
import { valueOf } from '../../support/level-format.js';

// The values of the common part of a level (DS-6). Each factory returns a
// Result: a datum that breaks the rule gives a level problem, never an
// exception (rule «One failure mechanism»).
// The border builds these values with the factories (LevelDtoMapper), so the
// rule of each factory enters through the border, in
// test/unit/adapters/level-dto.mapper.spec.ts (#294). The other rules enter
// through LevelValidators.check() and the root LevelDefinition (#255): the
// version rule and the TopologyId that finds a topology. No code of src/
// compares two orders or two versions, so equals() holds no test of its own
// (#294).
describe('LevelOrder', () => {
  it('should_deliver_the_place_when_it_is_a_safe_integer_of_1_or_more', () => {
    expect(deliveredBy(valueOf(LevelOrder.of(1)))).toEqual([1]);
    expect(deliveredBy(valueOf(LevelOrder.of(Number.MAX_SAFE_INTEGER)))).toEqual([
      Number.MAX_SAFE_INTEGER,
    ]);
  });
});

describe('LevelVersion', () => {
  it('should_deliver_the_version_when_it_is_a_safe_integer_of_1_or_more', () => {
    expect(deliveredBy(valueOf(LevelVersion.of(1)))).toEqual([1]);
    expect(deliveredBy(valueOf(LevelVersion.of(12)))).toEqual([12]);
  });
});

describe('TopologyId', () => {
  // An open value (decision 6): a topology that no code knows yet is a valid id.
  it('should_deliver_the_id_when_it_is_a_lowercase_slug', () => {
    const ids = ['hex', 'square', 'triangle', 'cube-3'];

    expect(ids.map((id) => deliveredBy(valueOf(TopologyId.of(id))))).toEqual(ids.map((id) => [id]));
  });
});
