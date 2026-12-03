import request from 'supertest';
import { signIn as signInTo } from './support/http/sign-in.js';
import { SequenceUserIdGenerator } from './support/auth/fakes.js';
import { createTestApp, type TestApp } from './support/http/test-app.js';
import { levelJson } from './support/level-format.js';
import { a5FailingFitJson } from './support/level-update.js';
import { testUserId } from './support/user-ids.js';

// API-FR-04: read and update the level definitions of Fit and Sort. The read
// needs no session. The update needs one, which SessionAspect checks, and
// AuthorizationAspect lets only a level editor reach UpdateLevels (Q4, #145,
// #180, #331): an idempotent batch that answers 204. API-FR-06: every error has the
// shared ErrorDto body.
const LEVELS_PATH = '/v1/levels';

// The user ids come in sign-up order, so the first account, ada, is the
// only level editor, and the second account, eve, is not one.
function levelsTestApp(): Promise<TestApp> {
  return createTestApp([], {
    userIds: new SequenceUserIdGenerator(),
    levelEditorIds: [testUserId(1)],
  });
}

// The ErrorDto of a 403 for an account outside the list of level editors.
const FORBIDDEN = {
  statusCode: 403,
  error: 'Forbidden',
  message: 'This account may not update levels',
  details: [],
  path: LEVELS_PATH,
};

// The ErrorDto of a 400 that lists one problem per broken level.
function badRequest(...details: string[]) {
  return {
    statusCode: 400,
    error: 'Bad Request',
    message: 'Request validation failed',
    details,
    path: LEVELS_PATH,
  };
}

describe('level endpoints (API-FR-04, API-FR-06)', () => {
  let testApp: TestApp;

  beforeEach(async () => {
    testApp = await levelsTestApp();
  });

  afterEach(async () => {
    await testApp.close();
  });

  const server = () => testApp.app.getHttpServer();

  const tokenOf = async (username: string) => (await signInTo(server(), username)).token;

  const list = () => request(server()).get(LEVELS_PATH);
  const update = (token: string, body: object) =>
    request(server()).put(LEVELS_PATH).set('Authorization', `Bearer ${token}`).send(body);

  // #145: an account outside the list gets 403, and the API saves nothing.
  it('should_answer_forbidden_and_keep_the_stored_levels_when_the_account_is_not_a_level_editor', async () => {
    const editor = await tokenOf('ada');
    const other = await tokenOf('eve');
    await update(editor, { levels: [levelJson('hexa-fit', 'fit-01', 1)] });

    const rejected = await update(other, {
      levels: [levelJson('hexa-fit', 'fit-01', 2), levelJson('hexa-sort')],
    });
    const read = await list();

    expect(rejected.status).toBe(403);
    expect(rejected.body).toEqual(FORBIDDEN);
    expect(read.body).toEqual({ levels: [levelJson('hexa-fit', 'fit-01', 1)] });
  });

  // #180, option A of 2026-11-28: LevelDtoMapper checks the body, and
  // SessionAspect gives its failure before AuthorizationAspect runs (#331). So
  // an account outside the list gets the 400 of the mapper for a malformed body.
  // The format and its bounds are public in docs/level-format.md and OpenAPI.
  it.each([
    [{ levels: 'fit-01' }, 'levels must be an array of objects'],
    [
      { levels: [{ ...levelJson('hexa-fit'), levelId: 'x'.repeat(65) }] },
      'levels[0]: levelId must be a non-blank string of 1 to 64 characters with no control character.',
    ],
  ])(
    'should_answer_bad_request_with_the_problem_of_the_mapper_and_save_nothing_when_the_account_is_not_a_level_editor_and_the_body_is_malformed',
    async (body, problem) => {
      await tokenOf('ada');
      const other = await tokenOf('eve');

      const rejected = await update(other, body);

      expect(rejected.status).toBe(400);
      expect(rejected.body).toEqual(badRequest(problem));
      expect((await list()).body).toEqual({ levels: [] });
    },
  );

  // The check of #20: the read gives the levels of each gameId.
  it('should_read_the_levels_of_each_game_id_when_a_signed_in_client_updated_them', async () => {
    const token = await tokenOf('ada');

    const updated = await update(token, {
      levels: [levelJson('hexa-sort'), levelJson('hexa-fit')],
    });
    const read = await list();

    expect(updated.status).toBe(204);
    expect(updated.text).toBe('');
    expect(read.status).toBe(200);
    expect(read.body).toEqual({ levels: [levelJson('hexa-fit'), levelJson('hexa-sort')] });
  });

  // The update checks a batch in two steps. LevelDtoMapper first checks the
  // fields and the common values of every level. Only when every level
  // passes, UpdateLevelsUseCase checks the rules of each level, A5 included.
  // So a wrong field hides the A5 problem of another level, and no level is
  // saved.
  it('should_name_only_the_level_with_an_extra_field_and_save_nothing_when_another_level_of_the_batch_fails_a5', async () => {
    const token = await tokenOf('ada');
    const extraField = { ...levelJson('hexa-fit', 'fit-02'), extra: true };

    const rejected = await update(token, {
      levels: [levelJson('hexa-sort'), extraField, a5FailingFitJson('fit-03')],
    });
    const read = await list();

    expect(rejected.status).toBe(400);
    expect(rejected.body).toEqual(
      badRequest(
        'gameId "hexa-fit", levelId "fit-02": a level holds exactly the fields gameId, levelId, order, version, topology and section',
      ),
    );
    expect(JSON.stringify(rejected.body.details)).not.toContain('fit-03');
    expect(read.body).toEqual({ levels: [] });
  });
});
