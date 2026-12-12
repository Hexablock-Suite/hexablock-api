import { EndpointTestApi } from './endpoint.test-api.js';

// A board of the API: the global board of a game, or the board of a level
// when it has a levelId.
export interface BoardName {
  readonly gameId: string;
  readonly levelId?: string;
}

// The place of a player on a board. The Testing API knows the userId, so a
// row names only the username.
interface Place {
  readonly rank: number;
  readonly username: string;
}

export interface LevelPlace extends Place {
  readonly stars: number;
  readonly moves: number;
  readonly elapsedMs: number;
}

export interface ScorePlace extends Place {
  readonly highScore: number;
}

export interface StandingPlace extends LevelPlace {
  readonly levelsCompleted: number;
}

// Testing API of the two leaderboard routes (API-FR-03).
export class LeaderboardEndpointTestApi extends EndpointTestApi {
  async whenReadingTheBoard(username: string, { gameId, levelId }: BoardName): Promise<this> {
    const game = `/v1/leaderboard/${encodeURIComponent(gameId)}`;
    const path = levelId === undefined ? game : `${game}/levels/${encodeURIComponent(levelId)}`;
    return this.when({ method: 'get', path, by: username });
  }

  thenTheLevelBoardIs(gameId: string, levelId: string, entries: readonly LevelPlace[]): void {
    this.thenTheAnswerIs(200, { gameId, levelId, entries: this.withUserIds(entries) });
  }

  // Each row of a board names its account: the userId and the username (#230).
  thenTheGlobalBoardIs(
    gameId: string,
    highScores: readonly ScorePlace[],
    standings: readonly StandingPlace[],
  ): void {
    this.thenTheAnswerIs(200, {
      gameId,
      highScores: this.withUserIds(highScores),
      standings: this.withUserIds(standings),
    });
  }

  private withUserIds(places: readonly Place[]): object[] {
    return places.map((place) => ({ ...place, userId: this.playerOf(place.username).userId }));
  }
}
