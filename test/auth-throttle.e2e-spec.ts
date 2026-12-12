import {
  AuthThrottleTestApi,
  type RateLimitedAnswer,
} from './support/testing-api/http/auth-throttle.test-api.js';

// API-FR-01, #170: sign-up and sign-in have a rate limit for each client.
// AUTH_RATE_LIMIT sets the number of requests of one client to each of the
// two routes in one minute. A request over the limit answers 429 before any
// use case runs, so it costs no hash work and stores nothing.
// TRUST_PROXY holds the number of proxy hops in front of the API (#264). It
// decides which address is the client.

const unauthorizedTimes = (times: number): RateLimitedAnswer[] =>
  Array<RateLimitedAnswer>(times).fill('unauthorized');

// Each test hashes several passwords with the scrypt cost of production and
// starts a new app, so one test can pass the default 15 s of the e2e tests on
// a busy CI runner.
describe('rate limit of sign-up and sign-in (API-FR-01)', { timeout: 20_000 }, () => {
  let throttle: AuthThrottleTestApi;

  beforeEach(() => {
    throttle = new AuthThrottleTestApi();
  });

  it('should_answer_429_and_store_no_user_when_a_client_signs_up_more_times_than_the_limit', async () => {
    throttle.givenTheRateLimit(2).givenAnAccount('ada').givenAnAccount('grace');

    await throttle.whenSigningUp('linus');

    throttle.thenTheAnswerIsTooManyRequests();
    throttle.thenTheClientMustWaitWithinTheWindow();
    throttle.thenTheStoredAccountsAre(['ada', 'grace']);
  });

  it('should_name_the_limit_and_the_requests_left_in_the_headers_when_a_client_signs_up_within_the_limit', async () => {
    throttle.givenTheRateLimit(2);

    await throttle.whenSigningUpEach(['ada', 'grace']);

    throttle.thenTheAnswersAre(['created', 'created']);
    throttle.thenTheAnswersCountDown(2, [1, 0]);
    throttle.thenEachAnswerNamesAResetWithinTheWindow();
  });

  // The two accounts use up the limit of sign-up, and their sign-ins use up
  // the limit of sign-in. The two limits count apart.
  it('should_answer_429_when_a_client_signs_in_more_times_than_the_limit_after_it_reaches_the_sign_up_limit', async () => {
    throttle.givenTheRateLimit(2).givenASignedInPlayer('ada').givenASignedInPlayer('grace');

    await throttle.whenSigningIn('ada');

    throttle.thenTheAnswerIsTooManyRequests();
    throttle.thenTheClientMustWaitWithinTheWindow();
  });

  it('should_answer_the_other_routes_when_the_client_is_over_the_sign_in_limit', async () => {
    throttle.givenTheRateLimit(1).givenASignedInPlayer('ada').givenARefusedSignIn('ada');

    await throttle.whenAskingForTheOtherRoutes('ada');

    throttle.thenBothRoutesAnswerOk();
  });

  it('should_answer_429_after_10_sign_ins_when_auth_rate_limit_is_not_set', async () => {
    throttle.givenNoRateLimitIsSet();

    await throttle.whenSigningInTimes(11, 'ada');

    throttle.thenTheAnswersAre([...unauthorizedTimes(10), 'too many requests']);
  });

  it('should_count_each_forwarded_client_apart_and_not_an_invented_leftmost_address_when_trust_proxy_is_1', async () => {
    throttle.givenTheRateLimit(1).givenOneTrustedProxy();

    await throttle.whenSigningInForwardedFor(
      '203.0.113.1',
      '203.0.113.2',
      '198.51.100.9, 203.0.113.1',
    );

    throttle.thenTheAnswersAre(['unauthorized', 'unauthorized', 'too many requests']);
  });

  it('should_give_no_new_count_to_a_forwarded_address_when_trust_proxy_is_not_set', async () => {
    throttle.givenTheRateLimit(1);

    await throttle.whenSigningInForwardedFor('203.0.113.1', '203.0.113.2');

    throttle.thenTheAnswersAre(['unauthorized', 'too many requests']);
  });

  it('should_answer_no_429_when_the_test_harness_signs_in_more_times_than_the_default_limit', async () => {
    await throttle.whenSigningInTimes(12, 'ada');

    throttle.thenTheAnswersAre(unauthorizedTimes(12));
  });
});
