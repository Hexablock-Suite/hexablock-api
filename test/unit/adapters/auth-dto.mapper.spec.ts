import { AuthDtoMapper } from '../../../src/adapters/http/auth-dto.mapper.js';

// One code point, two UTF-16 units.
const EMOJI = '\u{1F600}';

// Names that break the username rule: a character outside the rule, fewer
// than 3 or more than 32 characters.
const BROKEN_USERNAMES = ['a!', 'ab', '', 'a'.repeat(33), 'ada lovelace', `ad${EMOJI}`];

// Held cases (#335). They stay until #332 releases them. #332 moves the rule
// to LoginUseCase and brings its cases (ACC-16). Delete this file there.
describe('AuthDtoMapper.toLoginRequest', () => {
  // No stored user has a name that breaks the rule. So the mapper stops the
  // request with the failure of a wrong password, and sign-in keeps one way
  // to fail for bad credentials.
  it.each(BROKEN_USERNAMES)(
    'should_fail_with_invalid_credentials_when_the_sign_in_username_breaks_its_rule',
    (username) => {
      expect(AuthDtoMapper.toLoginRequest({ username, password: 'correct horse battery' })).toEqual(
        { ok: false, error: { kind: 'invalid-credentials' } },
      );
      expect(AuthDtoMapper.toLoginRequest({ username, password: 'x'.repeat(129) })).toEqual({
        ok: false,
        error: { kind: 'invalid-credentials' },
      });
    },
  );
});
