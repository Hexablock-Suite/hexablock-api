import { FixedClock } from '../../fixed-clock.js';
import { syncInstantOf } from '../../sync-instants.js';
import { EndpointTestApi, type HttpCall } from './endpoint.test-api.js';

const PROGRESS = '/v1/progress';

// Testing API of the sync and the read of a progress (API-FR-02).
export class ProgressEndpointTestApi extends EndpointTestApi {
  // The clock of the API stands at this instant.
  givenTheInstant(at: Date): this {
    return this.configure({ clock: new FixedClock(syncInstantOf(at)) });
  }

  async whenSyncing(username: string, body: object): Promise<this> {
    return this.when({ method: 'post', path: PROGRESS, by: username, body });
  }

  async whenSyncingWithNoToken(body: object): Promise<this> {
    return this.when({ method: 'post', path: PROGRESS, body });
  }

  async whenReadingTheProgress(username: string, gameId: string): Promise<this> {
    return this.when(this.read(username, gameId));
  }

  // One sync, and then one read of the same game.
  async whenSyncingAndReadingBack(
    username: string,
    body: { readonly gameId: string; readonly results: readonly object[] },
  ): Promise<this> {
    return this.when(
      { method: 'post', path: PROGRESS, by: username, body },
      this.read(username, body.gameId),
    );
  }

  thenTheAnswerIsTheProgress(progress: object): void {
    this.thenTheAnswerIs(200, progress);
  }

  // Every body of the when step holds exactly these fields.
  thenEachBodyHoldsOnlyTheFields(fields: readonly string[]): void {
    for (const { body } of this.answers()) {
      expect(Object.keys(body).sort()).toEqual(fields);
    }
  }

  thenTheReadGivesTheBodyOfTheSync(): void {
    const [synced, read] = this.answers();
    expect(read.body).toEqual(synced.body);
  }

  // The rows of a progress hold its level results too.
  thenNoProgressIsStored(): void {
    expect(this.stores().progress.all()).toEqual([]);
  }

  thenTheStoredHighScoreIs(username: string, gameId: string, highScore: number): void {
    const { userId } = this.playerOf(username);
    const stored = this.stores()
      .progress.all()
      .map(({ progress }) => progress)
      .find((progress) => progress.userId === userId && progress.gameId === gameId);
    expect(stored?.highScore).toBe(highScore);
  }

  private read(username: string, gameId: string): HttpCall {
    return { method: 'get', path: `${PROGRESS}/${encodeURIComponent(gameId)}`, by: username };
  }
}
