import type { MockInstance } from 'vitest';
import { ErrorProbeController } from '../../http/error-probe.controller.js';
import { spyOnNestLogger } from '../../nest-logger-spy.js';
import { EndpointTestApi } from './endpoint.test-api.js';

// One route for each kind of error (#184). ErrorProbeController gives the
// last three.
const ROUTE_OF = {
  'an unknown route': '/v1/no-such-resource',
  'a failed validation': '/v1/error-probe/items/abc',
  'a missing token': '/v1/error-probe/protected',
  'an unexpected error': '/v1/error-probe/crash',
};

export type HttpErrorKind = keyof typeof ROUTE_OF;

// Testing API of the HTTP border that every route shares: the health answer
// and the body and the log line of an error (API-FR-06).
export class HttpBorderTestApi extends EndpointTestApi {
  private errorLines: MockInstance | undefined;

  constructor() {
    super([ErrorProbeController]);
  }

  // Records the error lines of the app from now on. A hook of the test end
  // restores the logger.
  givenTheLogIsRecorded(): this {
    return this.given(async () => {
      await this.testApp();
      this.errorLines = spyOnNestLogger().error;
      onTestFinished(() => {
        vi.restoreAllMocks();
      });
    });
  }

  async whenAskingForTheHealth(): Promise<this> {
    return this.when({ method: 'get', path: '/v1/health' });
  }

  async whenARequestGives(kind: HttpErrorKind): Promise<this> {
    return this.when({ method: 'get', path: ROUTE_OF[kind] });
  }

  async whenAskingForAnUnknownRouteWithTheQuery(query: string): Promise<this> {
    return this.when({ method: 'get', path: ROUTE_OF['an unknown route'], query });
  }

  thenTheHealthIsOk(): void {
    this.thenTheAnswerIs(200, { status: 'ok' });
  }

  thenTheAnswerHidesTheUnexpectedError(): void {
    this.thenTheErrorIs(500, 'Internal Server Error', 'Internal server error');
  }

  // The message and the path name the route, and no part holds the query.
  thenTheAnswerNamesTheUnknownRouteWithNoQuery(): void {
    this.thenTheAnswerIsNotFound(`Cannot GET ${ROUTE_OF['an unknown route']}`);
  }

  thenTheBodyHoldsOnlyTheFields(fields: readonly string[]): void {
    expect(Object.keys(this.answer().body).sort()).toEqual(fields);
  }

  thenTheLogHoldsOneErrorLine(line: string): void {
    this.answer();
    expect(this.errorLines).toHaveBeenCalledOnce();
    expect(this.errorLines?.mock.calls[0]?.[0]).toBe(line);
  }

  thenTheLogDoesNotHold(text: string): void {
    this.answer();
    expect(JSON.stringify(this.errorLines?.mock.calls)).not.toContain(text);
  }
}
