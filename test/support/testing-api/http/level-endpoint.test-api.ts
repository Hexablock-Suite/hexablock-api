import type { Response } from 'supertest';
import { EndpointTestApi, type HttpCall } from './endpoint.test-api.js';

const LEVELS = '/v1/levels';
const READ: HttpCall = { method: 'get', path: LEVELS };

// Testing API of the update and the read of the levels (API-FR-04).
export class LevelEndpointTestApi extends EndpointTestApi {
  private readAfterTheUpdate: Response | undefined;

  // A text goes out as the JSON text of the body.
  async whenUpdatingTheLevels(username: string, body: object | string): Promise<this> {
    return this.update({ method: 'put', path: LEVELS, by: username, body });
  }

  async whenUpdatingTheLevelsWithNoToken(body: object | string): Promise<this> {
    return this.update({ method: 'put', path: LEVELS, body });
  }

  async whenReadingTheLevels(): Promise<this> {
    return this.when(READ);
  }

  thenTheUpdateIsAcceptedWithNoBody(): void {
    const answer = this.answer();
    expect(answer.status).toBe(204);
    expect(answer.text).toBe('');
  }

  // The levels of the read, in its order, and no unavailable level.
  thenTheReadGivesTheLevels(levels: readonly object[]): void {
    this.thenTheAnswerIs(200, { levels });
  }

  // What the public read gives after the update.
  thenTheStoredLevelsAre(levels: readonly object[]): void {
    this.answer();
    expect(this.readAfterTheUpdate?.status).toBe(200);
    expect(this.readAfterTheUpdate?.body).toEqual({ levels });
  }

  // Sends the update. Then it reads the levels, so a then step sees what the
  // update left.
  private async update(call: HttpCall): Promise<this> {
    await this.when(call);
    this.readAfterTheUpdate = await this.send(READ);
    return this;
  }
}
