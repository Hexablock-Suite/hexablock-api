import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { spyOnNestLogger } from './support/nest-logger-spy.js';
import { ErrorProbeController } from './support/http/error-probe.controller.js';
import { createTestApp, type TestApp } from './support/http/test-app.js';

// API-FR-06: every HTTP error has the same body shape.
const ERROR_BODY_KEYS = ['details', 'error', 'message', 'path', 'statusCode'];

describe('HTTP error body (API-FR-06)', () => {
  let testApp: TestApp;
  let app: INestApplication<App>;

  beforeEach(async () => {
    testApp = await createTestApp([ErrorProbeController]);
    app = testApp.app;
  });

  afterEach(async () => {
    await testApp.close();
    vi.restoreAllMocks();
  });

  it('should_hide_internal_message_when_handler_throws_unexpected_error', async () => {
    const response = await request(app.getHttpServer()).get('/v1/error-probe/crash');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
      details: [],
      path: '/v1/error-probe/crash',
    });
  });

  // X-03: the log line of an unexpected error keeps the name of the error
  // and its frames, never its message. The message of the probe quotes a
  // secret, as a message can quote a value that the client sent.
  it('should_log_the_error_name_and_no_message_when_handler_throws_unexpected_error', async () => {
    const { error } = spyOnNestLogger();

    await request(app.getHttpServer()).get('/v1/error-probe/crash');

    expect(error).toHaveBeenCalledOnce();
    expect(error.mock.calls[0]?.[0]).toBe('error=Error');
    expect(JSON.stringify(error.mock.calls)).not.toContain('hunter2');
  });

  // X-07: no error body holds the query of the request. Nest quotes the URL
  // of an unknown route in its message, so the query could reach the
  // message as well as the path.
  it('should_keep_the_query_out_of_the_body_when_the_url_of_an_error_holds_a_query', async () => {
    const response = await request(app.getHttpServer()).get(
      '/v1/no-such-resource?token=secret-token',
    );

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      statusCode: 404,
      error: 'Not Found',
      message: 'Cannot GET /v1/no-such-resource',
      details: [],
      path: '/v1/no-such-resource',
    });
  });

  // A missing route, a failed validation, a missing token and a crash give
  // four different errors. Each error is one case (#184).
  it.each([
    '/v1/no-such-resource',
    '/v1/error-probe/items/abc',
    '/v1/error-probe/protected',
    '/v1/error-probe/crash',
  ])('should_use_same_body_keys_when_errors_differ', async (url) => {
    const response = await request(app.getHttpServer()).get(url);

    expect(Object.keys(response.body).sort()).toEqual(ERROR_BODY_KEYS);
  });
});
