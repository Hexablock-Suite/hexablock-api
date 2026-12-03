import { Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { LoggingAspect } from '../../src/application/aspects/logging-aspect.js';
import type { ProtectedUpdateLevels } from '../../src/application/aspects/protected-ports.js';
import { UPDATE_LEVELS } from '../../src/application/levels/update-levels.use-case.js';
import { LEVEL_REPOSITORY } from '../../src/application/ports/level-repository.js';
import { STOPWATCH } from '../../src/application/ports/stopwatch.js';
import { TOKEN_ISSUER } from '../../src/application/ports/token-issuer.js';
import { USER_REPOSITORY } from '../../src/application/ports/user-repository.js';
import { ok } from '../../src/domain/shared/result.js';
import { UserId } from '../../src/domain/shared/user-id.js';
import { AppModule } from '../../src/infrastructure/app.module.js';
import { InMemoryUserRepository, PrefixTokenIssuer } from '../support/auth/fakes.js';
import { FakeStopwatch } from '../support/fake-stopwatch.js';
import { stubTestEnvironment } from '../support/http/test-app.js';
import { InMemoryLevelRepository } from '../support/in-memory-level-repository.js';
import { levelJson, levelValidators } from '../support/level-format.js';
import { listedJson } from '../support/level-store.js';
import { incomingLevel } from '../support/level-update.js';
import { UserMother } from '../support/object-mother/user-mother.js';
import { testUserId } from '../support/user-ids.js';
import { valueOf } from '../support/result.js';

// The stored accounts of users 1 and 2, and the token of each one, for the
// port of the level update (#331).
async function signedInAccounts() {
  const users = new InMemoryUserRepository();
  const tokens = new PrefixTokenIssuer();
  const [first, second] = [UserMother.account(1), UserMother.account(2)];
  valueOf(await users.add(first));
  valueOf(await users.add(second));
  return { users, tokens, token: tokens.issue(first), otherToken: tokens.issue(second) };
}

// AppModule is the composition root: it builds the aspect chain of
// UPDATE_LEVELS.
describe('AppModule level update chain', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  // #180, #331: UPDATE_LEVELS is LoggingAspect over SessionAspect over
  // AuthorizationAspect over UpdateLevelsUseCase. The authorization rejects an
  // account outside LEVEL_EDITOR_IDS before the use case saves, and the outer
  // layer writes the line of that rejected attempt. An editor passes both
  // layers, and the use case saves the level. The port checks the session
  // through the AuthenticateToken chain, so each call adds one line of that
  // name.
  it('should_log_the_rejected_attempt_and_save_only_the_level_of_the_editor_when_the_update_levels_port_is_called_by_an_account_outside_the_list_and_by_an_editor', async () => {
    stubTestEnvironment();
    vi.stubEnv('LEVEL_EDITOR_IDS', testUserId(1));
    const levels = new InMemoryLevelRepository(levelValidators());
    const accounts = await signedInAccounts();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(USER_REPOSITORY)
      .useValue(accounts.users)
      .overrideProvider(TOKEN_ISSUER)
      .useValue(accounts.tokens)
      .overrideProvider(LEVEL_REPOSITORY)
      .useValue(levels)
      .overrideProvider(STOPWATCH)
      .useValue(new FakeStopwatch(25))
      .compile();
    const updateLevels = moduleRef.get<ProtectedUpdateLevels>(UPDATE_LEVELS);
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const batch = [incomingLevel(levelJson('hexa-fit'))];

    const rejected = await updateLevels.execute({
      token: accounts.otherToken,
      input: ok({ levels: batch }),
    });
    const storedAfterRejection = await listedJson(levels);
    const accepted = await updateLevels.execute({
      token: accounts.token,
      input: ok({ levels: batch }),
    });

    expect(updateLevels).toBeInstanceOf(LoggingAspect);
    expect(rejected).toEqual({
      ok: false,
      error: { kind: 'not-a-level-editor', userId: valueOf(UserId.from(testUserId(2))) },
    });
    expect(storedAfterRejection).toEqual([]);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      `useCase=UpdateLevels outcome=failure kind=not-a-level-editor userId=${testUserId(2)} elapsedMs=75`,
    );
    expect(accepted).toEqual({ ok: true, value: undefined });
    expect(log.mock.calls).toEqual([
      ['useCase=AuthenticateToken outcome=success elapsedMs=25'],
      ['useCase=AuthenticateToken outcome=success elapsedMs=25'],
      ['useCase=UpdateLevels outcome=success elapsedMs=75'],
    ]);
    expect(await listedJson(levels)).toEqual([levelJson('hexa-fit')]);
    await moduleRef.close();
  });
});
