import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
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
