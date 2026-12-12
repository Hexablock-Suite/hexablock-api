import type { Type } from '@nestjs/common';
import request, { type Response } from 'supertest';
import { SequenceUserIdGenerator } from '../../auth/fakes.js';
import { type SignedInUser, signIn } from '../../http/sign-in.js';
import { storeLevels } from '../../http/stored-levels.js';
import { createTestApp, type TestApp, type TestAppOptions } from '../../http/test-app.js';
import type { TestStores } from '../../http/test-stores.js';
import type { LevelJson } from '../../level-format.js';
import { testUserId } from '../../user-ids.js';
import { Arrangements } from '../arrangements.js';
import { WhenOutcome } from '../when-outcome.js';

// One request of a step. `by` names the signed-in player whose token goes
// with it, and `scheme` is the text before that token. A request with no
// `by` sends no token. A text body goes out as it is, as JSON.
export interface HttpCall {
  readonly method: 'get' | 'post' | 'put';
  readonly path: string;
  readonly query?: string;
  readonly by?: string;
  readonly scheme?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: object | string;
}

// The common part of the Testing APIs of the endpoints (API-NFR-01, #503).
// It starts AppModule on the stores of TestStores, sends the requests and
// keeps the answers. The routes, the tokens and the status codes stay here
// and in the subclasses, so a clean test names none. The given steps wait in
// a list, and the when step starts the app and runs them. A given step that
// gets another answer than it needs throws. A hook of the test end closes
// the app. A then step fails when no when step ran.
export abstract class EndpointTestApi {
  private readonly arrangements = new Arrangements();
  private readonly outcome = new WhenOutcome<readonly Response[]>();
  private readonly players = new Map<string, SignedInUser>();
  private options: TestAppOptions = {};
  private started: TestApp | undefined;
  // The path of the last request of the when step, with no query.
  private lastPath = '';

  constructor(private readonly controllers: Type<unknown>[] = []) {}

  // The player has an account and a token.
  givenASignedInPlayer(username: string): this {
    return this.given(async () => {
      this.players.set(
        username,
        await signIn((await this.testApp()).app.getHttpServer(), username),
      );
    });
  }

  // The player has an account and a token, and is the only level editor
  // (#145). The user ids come in sign-up order, and the list of level editors
  // holds the first one. So this step comes before any other account.
  givenASignedInLevelEditor(username: string): this {
    this.configure({
      userIds: new SequenceUserIdGenerator(),
      levelEditorIds: [testUserId(1)],
    });
    this.givenASignedInPlayer(username);
    return this.given(() => {
      if (this.playerOf(username).userId !== testUserId(1)) {
        throw new Error('Give the level editor before any other account.');
      }
    });
  }

  // The level definitions hold these levels.
  givenTheStoredLevels(...levels: LevelJson[]): this {
    return this.given(async () => storeLevels(await this.testApp(), ...levels));
  }

  // The player synced this body, and the API accepted it.
  givenASync(username: string, body: object): this {
    return this.givenAnAnswer(200, { method: 'post', path: '/v1/progress', by: username, body });
  }

  // The level editor updated the levels, and the API accepted them.
  givenAnUpdateOfTheLevels(username: string, levels: readonly LevelJson[]): this {
    return this.givenAnAnswer(204, {
      method: 'put',
      path: '/v1/levels',
      by: username,
      body: { levels },
    });
  }

  thenTheAnswerIsBadRequest(...details: readonly string[]): void {
    this.thenTheErrorIs(400, 'Bad Request', 'Request validation failed', details);
  }

  thenTheAnswerIsUnauthorized(message: string): void {
    this.thenTheErrorIs(401, 'Unauthorized', message);
  }

  thenTheAnswerIsForbidden(message: string): void {
    this.thenTheErrorIs(403, 'Forbidden', message);
  }

  thenTheAnswerIsNotFound(message: string): void {
    this.thenTheErrorIs(404, 'Not Found', message);
  }

  // The last answer has this status and the shared ErrorDto body
  // (API-FR-06), with the path of its request.
  protected thenTheErrorIs(
    statusCode: number,
    error: string,
    message: string,
    details: readonly string[] = [],
  ): void {
    this.thenTheAnswerIs(statusCode, { statusCode, error, message, details, path: this.lastPath });
  }

  // The last answer has this status and exactly this body.
  protected thenTheAnswerIs(status: number, body: unknown): void {
    const answer = this.answer();
    expect(answer.status).toBe(status);
    expect(answer.body).toEqual(body);
  }

  protected given(step: () => unknown): this {
    this.arrangements.add(step);
    return this;
  }

  // Sends a request before the when step. Another status is a defect of the
  // scenario, so it throws.
  protected givenAnAnswer(status: number, call: HttpCall): this {
    return this.given(async () => {
      const answer = await this.send(call);
      if (answer.status !== status) {
        throw new Error(
          `${call.method} ${call.path} answered ${answer.status} in a given step, not ${status}.`,
        );
      }
    });
  }

  // Adds options of the app. The app starts later, in the when step.
  protected configure(options: TestAppOptions): this {
    this.options = { ...this.options, ...options };
    return this;
  }

  // Runs the given steps, then sends each request in order and keeps the
  // answers.
  protected async when(...calls: readonly HttpCall[]): Promise<this> {
    await this.arrangements.run();
    await this.outcome.record(async () => {
      const answers: Response[] = [];
      for (const call of calls) {
        answers.push(await this.send(call));
        this.lastPath = call.path;
      }
      return answers;
    });
    return this;
  }

  protected answers(): readonly Response[] {
    return this.outcome.value();
  }

  // The answer of the last request of the when step.
  protected answer(): Response {
    const answer = this.answers().at(-1);
    if (answer === undefined) {
      throw new Error('The when step sent no request.');
    }
    return answer;
  }

  // The stores of the app after the when step.
  protected stores(): TestStores {
    this.outcome.ran();
    if (this.started === undefined) {
      throw new Error('The app did not start.');
    }
    return this.started.stores;
  }

  // Starts the app once, with the options of the given steps.
  protected async testApp(): Promise<TestApp> {
    if (this.started === undefined) {
      const testApp = await createTestApp(this.controllers, this.options);
      this.started = testApp;
      onTestFinished(() => testApp.close());
    }
    return this.started;
  }

  protected async send(call: HttpCall): Promise<Response> {
    const { method, path, query = '', by, scheme = 'Bearer ', headers = {}, body } = call;
    const { app } = await this.testApp();
    const sent = request(app.getHttpServer())[method](`${path}${query}`).set(headers);
    if (by !== undefined) {
      sent.set('Authorization', `${scheme}${this.playerOf(by).token}`);
    }
    if (typeof body === 'string') {
      sent.set('Content-Type', 'application/json');
    }
    return body === undefined ? sent : sent.send(body);
  }

  // The token and the user id of a player that a given step signed in.
  protected playerOf(username: string): SignedInUser {
    const player = this.players.get(username);
    if (player === undefined) {
      throw new Error(`Give the signed-in player ${username} before this step.`);
    }
    return player;
  }
}
