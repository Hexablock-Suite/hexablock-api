import { levelJson } from '../../support/level-format.js';
import { changedStarsFitJson } from '../../support/level-update.js';
import { LevelMother } from '../../support/object-mother/level-mother.js';
import { LevelDefinitionTestApi } from '../../support/testing-api/level-definition.test-api.js';

// The aggregate root LevelDefinition is tested through its Testing API, with
// the real levels of docs/level-format.md (#503). The specs of LevelValidators
// hold the rules of a section, and update-levels.use-case.spec.ts holds the
// rest of the version rule: the absent level, the older version, the repeated
// content and the broken row.
let level: LevelDefinitionTestApi;

beforeEach(() => {
  level = new LevelDefinitionTestApi();
});

// The identity of the root is the gameId plus the levelId (DS-6, DS-11).
describe('LevelDefinition identity', () => {
  it('should_be_the_same_level_when_the_game_and_the_level_id_are_equal', async () => {
    level.givenALevel(levelJson('hexa-sort', 'sort-01', 1));

    await level.whenComparingWithTheLevel({
      ...levelJson('hexa-sort', 'sort-01', 2),
      order: 2,
      topology: 'square',
      section: { ...LevelMother.sortSection(), stars: [{ maxMoves: 50 }] },
    });

    level.thenTheyAreTheSameLevel();
  });

  it('should_be_another_level_when_the_level_id_differs', async () => {
    level.givenALevel(levelJson('hexa-fit', 'fit-01'));

    await level.whenComparingWithTheLevel(levelJson('hexa-fit', 'fit-02'));

    level.thenTheyAreNotTheSameLevel();
  });

  it('should_be_another_level_when_the_game_differs', async () => {
    level.givenALevel(levelJson('hexa-fit', 'level-01'));

    await level.whenComparingWithTheLevel(levelJson('hexa-sort', 'level-01'));

    level.thenTheyAreNotTheSameLevel();
  });

  // The repository saves a level only under its own key (#80).
  it('should_confirm_its_identity_when_asked_with_its_own_game_and_level_id', async () => {
    level.givenALevel(levelJson('hexa-fit', 'fit-01'));

    await level.whenAskedIfItIsIdentifiedBy('hexa-fit', 'fit-01');

    level.thenItConfirmsTheIdentity();
  });

  it('should_deny_the_identity_when_asked_with_another_level_id', async () => {
    level.givenALevel(levelJson('hexa-fit', 'fit-01'));

    await level.whenAskedIfItIsIdentifiedBy('hexa-fit', 'fit-02');

    level.thenItDeniesTheIdentity();
  });

  it('should_deny_the_identity_when_asked_with_another_game', async () => {
    level.givenALevel(levelJson('hexa-fit', 'fit-01'));

    await level.whenAskedIfItIsIdentifiedBy('hexa-sort', 'fit-01');

    level.thenItDeniesTheIdentity();
  });
});

// S3-10: the stored copy accepts a copy of the same level with a higher
// version, and with an equal version only when it repeats the stored
// content. It rejects a lower version with older-version, and an equal
// version with other content with changed-content. The rule lives in the
// root, and LevelRepository.update() runs it again under its lock (#80).
// #293: the rule answers through decideReplace() alone, and no case of
// this describe calls accepts() or isOlderThan() directly.
describe('LevelDefinition and the version rule of S3-10', () => {
  // The content of the rule is the order, the topology and the section, so
  // an equal version with another topology is other content too. A Sort level
  // takes any topology, so the two copies differ in nothing else.
  it('should_reject_the_incoming_copy_with_changed_content_when_the_valid_stored_level_has_an_equal_version_and_another_topology', async () => {
    level
      .givenALevel(levelJson('hexa-sort', 'sort-01', 2))
      .givenTheStoredLevel({ ...levelJson('hexa-sort', 'sort-01', 2), topology: 'square' });

    await level.whenDecidingToReplaceTheStoredLevel();

    level.thenTheDecisionFailsWith('changed-content');
  });

  // The section comparison holds each list of the section in order, so the
  // witness entries of the stored content in another order are other
  // content too.
  it('should_reject_the_incoming_copy_with_changed_content_when_the_valid_stored_level_lists_the_witness_placements_in_another_order', async () => {
    const { section, placeA, placeB, placeC } = LevelMother.fitParts();
    level
      .givenALevel({
        ...levelJson('hexa-fit'),
        section: { ...section, witness: [placeC, placeB, placeA] },
      })
      .givenTheStoredLevel({
        ...levelJson('hexa-fit'),
        section: { ...section, witness: [placeA, placeB, placeC] },
      });

    await level.whenDecidingToReplaceTheStoredLevel();

    level.thenTheDecisionFailsWith('changed-content');
  });

  // The rule compares two copies of one level. Another level is a defect
  // of the caller, not a datum of a level, so this guard throws.
  it('should_throw_when_the_valid_stored_level_holds_another_level', async () => {
    level
      .givenALevel(levelJson('hexa-fit', 'fit-01'))
      .givenTheStoredLevel(levelJson('hexa-fit', 'fit-02'));

    await level.whenDecidingToReplaceTheStoredLevel();

    level.thenTheDecisionThrows(
      new RangeError('The version rule compares two copies of one level.'),
    );
  });

  // S3-10, DS-11: a higher version passes whatever its content, so an
  // update that raises the version and changes the level reaches the
  // players.
  it('should_give_the_incoming_copy_when_the_valid_stored_level_has_a_lower_version_and_other_content', async () => {
    level
      .givenALevel(changedStarsFitJson('fit-01', 3))
      .givenTheStoredLevel(levelJson('hexa-fit', 'fit-01', 2));

    await level.whenDecidingToReplaceTheStoredLevel();

    level.thenTheDecisionGivesTheLevel(changedStarsFitJson('fit-01', 3));
  });
});

// DS-6, decided on #134: the most stars that a result can carry is the
// number of star thresholds of its level (#135). The first row is the Fit
// example, with its three thresholds, and the last one is a Sort level.
describe('LevelDefinition and the stars of a play', () => {
  it.each([
    [3, levelJson('hexa-fit')],
    [
      1,
      {
        ...levelJson('hexa-fit'),
        section: {
          ...LevelMother.fitParts().section,
          stars: [{ maxMoves: 12, maxElapsedMs: 120_000 }],
        },
      },
    ],
    [
      2,
      {
        ...levelJson('hexa-sort'),
        section: { ...LevelMother.sortSection(), stars: [{ maxMoves: 40 }, { maxMoves: 30 }] },
      },
    ],
  ])(
    'should_give_the_count_of_star_thresholds_when_asked_the_most_stars',
    async (thresholds, json) => {
      level.givenALevel(json);

      await level.whenAskedForTheMostStars();

      level.thenTheMostStarsAre(thresholds);
    },
  );
});
