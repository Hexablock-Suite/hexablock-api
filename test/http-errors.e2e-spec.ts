import {
  HttpBorderTestApi,
  type HttpErrorKind,
} from './support/testing-api/http/http-border.test-api.js';

// API-FR-06: every HTTP error has the same body shape.
const ERROR_BODY_KEYS = ['details', 'error', 'message', 'path', 'statusCode'];

describe('HTTP error body (API-FR-06)', () => {
  let border: HttpBorderTestApi;

  beforeEach(() => {
    border = new HttpBorderTestApi();
  });

  it('should_hide_internal_message_when_handler_throws_unexpected_error', async () => {
    await border.whenARequestGives('an unexpected error');

    border.thenTheAnswerHidesTheUnexpectedError();
  });

  // X-03: the log line of an unexpected error keeps the name of the error
  // and its frames, never its message. The message of the probe quotes a
  // secret, as a message can quote a value that the client sent.
  it('should_log_the_error_name_and_no_message_when_handler_throws_unexpected_error', async () => {
    border.givenTheLogIsRecorded();

    await border.whenARequestGives('an unexpected error');

    border.thenTheLogHoldsOneErrorLine('error=Error');
    border.thenTheLogDoesNotHold('hunter2');
  });

  // X-07: no error body holds the query of the request. Nest quotes the URL
  // of an unknown route in its message, so the query could reach the
  // message as well as the path.
  it('should_keep_the_query_out_of_the_body_when_the_url_of_an_error_holds_a_query', async () => {
    await border.whenAskingForAnUnknownRouteWithTheQuery('?token=secret-token');

    border.thenTheAnswerNamesTheUnknownRouteWithNoQuery();
  });

  // A missing route, a failed validation, a missing token and a crash give
  // four different errors. Each error is one case (#184).
  it.each<HttpErrorKind>([
    'an unknown route',
    'a failed validation',
    'a missing token',
    'an unexpected error',
  ])('should_use_same_body_keys_when_errors_differ', async (kind) => {
    await border.whenARequestGives(kind);

    border.thenTheBodyHoldsOnlyTheFields(ERROR_BODY_KEYS);
  });
});
