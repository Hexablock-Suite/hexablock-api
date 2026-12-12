import { levelJson } from '../../support/level-format.js';
import {
  a5FailingFitJson,
  changedStarsFitJson,
  reversedKeysJson,
} from '../../support/level-update.js';
import { UpdateLevelsTestApi } from '../../support/testing-api/update-levels.test-api.js';

// The update of API-FR-04 (#81). The use case checks every level of the
// batch through LevelValidators before it saves any level: a level that
// breaks a rule gives one problem, and a key that comes twice gives
// repeated-level to every entry after the first, so no level is saved. Then
// it saves level by level, each in its own transaction, through
// LevelRepository.update(). The change of each update runs the version rule
// of S3-10, so a lower version fails, and an equal version passes only when
// it repeats the stored content; the other levels of the batch are saved.
// The request carries the UserId of the account, as LevelDtoMapper builds
// it. The use case reads no user id: AuthorizationAspect checks it before
// (#180).
describe('UpdateLevelsUseCase (API-FR-04)', () => {
  let update: UpdateLevelsTestApi;

  beforeEach(() => {
    update = new UpdateLevelsTestApi();
  });

  it('should_save_every_level_when_each_level_of_the_batch_passes_its_check', async () => {
    await update.whenUpdating([levelJson('hexa-sort'), levelJson('hexa-fit')]);

    update.thenTheUpdateSucceeds();
    update.thenTheStoredLevelsAre([levelJson('hexa-fit'), levelJson('hexa-sort')]);
  });

  // An empty batch breaks no rule, so it succeeds and saves nothing.
  it('should_succeed_and_save_nothing_when_the_batch_holds_no_level', async () => {
    await update.whenUpdating([]);

    update.thenTheUpdateSucceeds();
    update.thenNoLevelWasSaved();
    update.thenTheStoredLevelsAre([]);
  });

  // The whole batch passes its check before the first save. So a broken
  // level leaves every stored level as it was, also the levels of the
  // batch that pass their check.
  it('should_save_no_level_and_report_the_broken_level_when_a_fit_level_of_the_batch_fails_a5', async () => {
    update.givenTheStoredLevels([levelJson('hexa-sort')]);

    await update.whenUpdating([levelJson('hexa-sort', 'sort-01', 2), a5FailingFitJson()]);

    update.thenTheUpdateFailsWith([['hexa-fit', 'fit-01', 'inexact-witness']]);
    update.thenNoLevelWasSaved();
    update.thenTheStoredLevelsAre([levelJson('hexa-sort')]);
  });

  // Hexa Lines has no level files, so no LevelValidator builds its level. The
  // other level of the batch is not saved.
  it('should_save_no_level_and_report_the_level_when_the_game_of_a_level_of_the_batch_has_no_levels', async () => {
    const lines = { ...levelJson('hexa-sort', 'lines-01'), gameId: 'hexa-lines' };
    update.givenTheStoredLevels([levelJson('hexa-sort')]);

    await update.whenUpdating([levelJson('hexa-sort', 'sort-01', 2), lines]);

    update.thenTheUpdateFailsWith([['hexa-lines', 'lines-01', 'game-without-levels']]);
    update.thenNoLevelWasSaved();
    update.thenTheStoredLevelsAre([levelJson('hexa-sort')]);
  });

  // The check does not stop at the first broken level: each broken level gives
  // one problem, in the order of the batch (LVL-32).
  it('should_report_each_broken_level_when_two_levels_of_the_batch_break_a_rule', async () => {
    const lines = { ...levelJson('hexa-sort', 'lines-01'), gameId: 'hexa-lines' };

    await update.whenUpdating([a5FailingFitJson(), lines]);

    update.thenTheUpdateFailsWith([
      ['hexa-fit', 'fit-01', 'inexact-witness'],
      ['hexa-lines', 'lines-01', 'game-without-levels'],
    ]);
  });

  // A key that comes twice in the batch is a rule of the batch itself: the
  // second entry of the key gets repeated-level in the check, whatever its
  // content, and no level of the batch is saved.
  it('should_save_no_level_and_report_the_repeated_level_when_a_level_key_comes_twice_in_the_batch', async () => {
    const changed = { ...levelJson('hexa-fit'), order: 2 };

    await update.whenUpdating([levelJson('hexa-fit'), levelJson('hexa-fit', 'fit-02'), changed]);

    update.thenTheUpdateFailsWith([['hexa-fit', 'fit-01', 'repeated-level']]);
    update.thenNoLevelWasSaved();
  });

  // One problem per level, in the order of the batch: an entry that breaks
  // its own rule keeps that problem, and the plain duplicate of the key
  // gets repeated-level.
  it('should_report_one_problem_per_level_when_a_repeated_level_also_breaks_its_own_rule', async () => {
    await update.whenUpdating([levelJson('hexa-fit'), levelJson('hexa-fit'), a5FailingFitJson()]);

    update.thenTheUpdateFailsWith([
      ['hexa-fit', 'fit-01', 'repeated-level'],
      ['hexa-fit', 'fit-01', 'inexact-witness'],
    ]);
    update.thenNoLevelWasSaved();
  });

  // The key of a level is its gameId and its levelId together, so two games
  // can use one levelId. No entry of this batch repeats a key.
  it('should_save_both_levels_when_two_games_of_the_batch_use_one_level_id', async () => {
    await update.whenUpdating([
      levelJson('hexa-fit', 'level-01'),
      levelJson('hexa-sort', 'level-01'),
    ]);

    update.thenTheUpdateSucceeds();
    update.thenTheStoredLevelsAre([
      levelJson('hexa-fit', 'level-01'),
      levelJson('hexa-sort', 'level-01'),
    ]);
  });

  // The version rule runs inside update(), under the lock of the level. A
  // lower version saves nothing for that level. Each level is its own
  // aggregate, so the other levels of the batch are saved.
  it('should_reject_the_lower_version_and_save_the_other_levels_when_a_stored_level_is_newer', async () => {
    update.givenTheStoredLevels([levelJson('hexa-fit', 'fit-01', 2)]);

    await update.whenUpdating([levelJson('hexa-fit', 'fit-01', 1), levelJson('hexa-sort')]);

    update.thenTheUpdateFailsWith([['hexa-fit', 'fit-01', 'older-version']]);
    update.thenTheStoredLevelsAre([levelJson('hexa-fit', 'fit-01', 2), levelJson('hexa-sort')]);
  });

  // An equal version with other content would overwrite the stored content
  // without raising the version, so the level problem changed-content stops
  // that level. Each level is its own aggregate, so the other level of the
  // batch is saved. Here the order of the level changes.
  it('should_reject_the_level_with_changed_content_and_save_the_other_level_when_a_level_keeps_the_stored_version_with_another_order', async () => {
    update.givenTheStoredLevels([levelJson('hexa-sort')]);

    await update.whenUpdating([{ ...levelJson('hexa-sort'), order: 2 }, levelJson('hexa-fit')]);

    update.thenTheUpdateFailsWith([['hexa-sort', 'sort-01', 'changed-content']]);
    update.thenTheStoredLevelsAre([levelJson('hexa-fit'), levelJson('hexa-sort')]);
  });

  // The section is content too: here one star threshold of it changes.
  it('should_reject_the_level_with_changed_content_and_save_the_other_level_when_a_level_keeps_the_stored_version_with_another_section', async () => {
    update.givenTheStoredLevels([levelJson('hexa-fit')]);

    await update.whenUpdating([changedStarsFitJson(), levelJson('hexa-fit', 'fit-02')]);

    update.thenTheUpdateFailsWith([['hexa-fit', 'fit-01', 'changed-content']]);
    update.thenTheStoredLevelsAre([levelJson('hexa-fit'), levelJson('hexa-fit', 'fit-02')]);
  });

  // #147: a stored row that breaks a rule has no level, but its version
  // column can still hold a valid version. The version rule of S3-10 then
  // compares with it: a lower version saves nothing and gives older-version.
  // The other levels of the batch are saved.
  it('should_reject_the_lower_version_and_keep_the_broken_row_when_the_broken_row_holds_a_higher_version', async () => {
    update.givenABrokenRowOf(levelJson('hexa-fit'), 3);

    await update.whenUpdating([levelJson('hexa-fit', 'fit-01', 2), levelJson('hexa-sort')]);

    update.thenTheUpdateFailsWith([['hexa-fit', 'fit-01', 'older-version']]);
    update.thenTheUnavailableLevelsAre([
      { gameId: 'hexa-fit', levelId: 'fit-01', reason: 'invalid-figure' },
    ]);
    update.thenTheStoredLevelsAre([levelJson('hexa-sort')]);
  });

  // An equal version passes, so the same packaged level replaces its broken row.
  it('should_replace_the_broken_row_when_the_level_has_the_version_of_the_broken_row', async () => {
    update.givenABrokenRowOf(levelJson('hexa-fit'), 3);

    await update.whenUpdating([levelJson('hexa-fit', 'fit-01', 3)]);

    update.thenTheUpdateSucceeds();
    update.thenTheUnavailableLevelsAre([]);
    update.thenTheStoredLevelsAre([levelJson('hexa-fit', 'fit-01', 3)]);
  });

  // A higher version passes the version rule, so the level replaces its
  // broken row.
  it('should_replace_the_broken_row_when_the_level_has_a_higher_version', async () => {
    update.givenABrokenRowOf(levelJson('hexa-fit'), 3);

    await update.whenUpdating([levelJson('hexa-fit', 'fit-01', 4)]);

    update.thenTheUpdateSucceeds();
    update.thenTheUnavailableLevelsAre([]);
    update.thenTheStoredLevelsAre([levelJson('hexa-fit', 'fit-01', 4)]);
  });

  // A version column that breaks its rule gives no version to compare, so
  // any valid version replaces the row.
  it('should_replace_the_broken_row_with_any_version_when_the_stored_version_breaks_its_rule', async () => {
    update.givenABrokenRowWithABrokenVersionOf(levelJson('hexa-fit'));

    await update.whenUpdating([levelJson('hexa-fit', 'fit-01', 1)]);

    update.thenTheUpdateSucceeds();
    update.thenTheUnavailableLevelsAre([]);
    update.thenTheStoredLevelsAre([levelJson('hexa-fit', 'fit-01', 1)]);
  });

  // S3-10: a higher version replaces the stored level.
  it('should_replace_the_stored_level_when_the_update_has_a_higher_version', async () => {
    update.givenTheStoredLevels([levelJson('hexa-fit', 'fit-01', 1)]);

    await update.whenUpdating([levelJson('hexa-fit', 'fit-01', 2)]);

    update.thenTheUpdateSucceeds();
    update.thenTheStoredLevelsAre([levelJson('hexa-fit', 'fit-01', 2)]);
  });

  // S3-10: an equal version passes, so a repeated batch is safe. The copies
  // of the second call repeat the content that the first call saved.
  it('should_accept_the_equal_version_and_keep_each_level_when_the_same_batch_is_sent_again', async () => {
    const batch = [levelJson('hexa-fit'), levelJson('hexa-sort')];
    update.givenAnUpdateOf(batch);

    await update.whenUpdating(batch);

    update.thenTheUpdateSucceeds();
    update.thenTheStoredLevelsAre([levelJson('hexa-fit'), levelJson('hexa-sort')]);
  });

  // S3-10: an equal version passes when the copy repeats the stored content.
  // A JSON object has no key order, so the same content with the keys of the
  // level and of its section in the reverse order repeats it.
  it('should_accept_the_equal_version_when_the_same_content_arrives_with_its_json_keys_in_another_order', async () => {
    update.givenAnUpdateOf([levelJson('hexa-fit')]);

    await update.whenUpdating([reversedKeysJson(levelJson('hexa-fit'))]);

    update.thenTheUpdateSucceeds();
    update.thenTheStoredLevelsAre([levelJson('hexa-fit')]);
  });

  // Each level is saved in its own transaction. A save that throws stops
  // the batch and keeps the levels saved before it.
  it('should_keep_the_levels_saved_before_a_failed_save_when_a_save_of_the_batch_fails', async () => {
    const batch = [levelJson('hexa-fit'), levelJson('hexa-sort'), levelJson('hexa-fit', 'fit-02')];
    update.givenTheSecondSaveFails();

    await update.whenUpdating(batch);

    update.thenTheUpdateRejectsWithTheSaveFailure();
    update.thenTheStoredLevelsAre([levelJson('hexa-fit')]);
  });

  // Each level is saved in its own transaction, so a retry of the same batch
  // saves each level again: an equal version passes (S3-10). The use case
  // depends only on the LevelUpdater role, so the level store of this case
  // has only update() (#193).
  it('should_save_every_level_when_the_same_batch_is_retried_after_a_failed_save', async () => {
    const batch = [levelJson('hexa-fit'), levelJson('hexa-sort'), levelJson('hexa-fit', 'fit-02')];
    update.givenAFailedUpdateOf(batch);

    await update.whenUpdating(batch);

    update.thenTheUpdateSucceeds();
    update.thenTheStoredLevelsAre([
      levelJson('hexa-fit'),
      levelJson('hexa-fit', 'fit-02'),
      levelJson('hexa-sort'),
    ]);
  });

  // Two updates can race between the check and the save. The newer update
  // saves first here. The version rule runs again inside update(), so the
  // older update loses, and the use case reports a level problem, not an
  // error.
  it('should_report_older_version_for_the_losing_update_when_a_newer_update_saves_between_its_check_and_its_save', async () => {
    update
      .givenTheStoredLevels([levelJson('hexa-fit', 'fit-01', 1)])
      .givenANewerUpdateSavesBeforeEachSave([levelJson('hexa-fit', 'fit-01', 3)]);

    await update.whenUpdating([levelJson('hexa-fit', 'fit-01', 2)]);

    update.thenTheUpdateFailsWith([['hexa-fit', 'fit-01', 'older-version']]);
    update.thenTheStoredLevelsAre([levelJson('hexa-fit', 'fit-01', 3)]);
  });

  // Two updates race with one version and other content. The first update
  // saves between the check and the save of the second one. The rule runs
  // again inside update(), so the second copy loses with changed-content,
  // and the first copy stays.
  it('should_keep_the_first_copy_and_report_changed_content_when_two_updates_race_with_one_version_and_other_content', async () => {
    update
      .givenTheStoredLevels([levelJson('hexa-fit', 'fit-01', 1)])
      .givenANewerUpdateSavesBeforeEachSave([changedStarsFitJson('fit-01', 2)]);

    await update.whenUpdating([levelJson('hexa-fit', 'fit-01', 2)]);

    update.thenTheUpdateFailsWith([['hexa-fit', 'fit-01', 'changed-content']]);
    update.thenTheStoredLevelsAre([changedStarsFitJson('fit-01', 2)]);
  });
});
