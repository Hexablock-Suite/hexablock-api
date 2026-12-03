import { receiveValueOf } from '../../../src/adapters/received.js';
import { DrizzleLeaderboardReader } from '../../../src/adapters/persistence/drizzle-leaderboard-reader.js';
import type { PersistenceDatabase } from '../../../src/adapters/persistence/drizzle-user-repository.js';
import {
  GetGlobalLeaderboardUseCase,
  type GlobalLeaderboard,
} from '../../../src/application/leaderboard/get-global-leaderboard.use-case.js';
import type { GameId } from '../../../src/domain/progress/game-id.js';
import type { Result } from '../../../src/domain/shared/result.js';
import {
  BoardMother,
  type Ranked,
  type ScoreRow,
  type StandingRow,
} from '../object-mother/board-mother.js';
import { ProgressMother } from '../object-mother/progress-mother.js';
import { type PlayedGame, StoredProgress } from '../stored-progress.js';
import { testUserId } from '../user-ids.js';
import { Arrangements } from './arrangements.js';
import { rowsOf, standingTotalsOf } from './get-global-leaderboard.test-api.js';
import { WhenOutcome } from './when-outcome.js';

// A row of a ranked global board as a test states it. A row that names no
// username has the name player<n> of player n.
type NamedRow<TRow> = Ranked<TRow> & { readonly username?: string };

// The rows of the two ranked global boards of a game, in board order.
export interface StoredGlobalRows {
  readonly highScores?: readonly NamedRow<ScoreRow>[];
  readonly standings?: readonly NamedRow<StandingRow>[];
}

// Testing API of GetGlobalLeaderboardUseCase with the real
// DrizzleLeaderboardReader over a database of the test (API-FR-03). The rules
// of the filters, the totals and the usernames run in the reader, so a double
// of the reader cannot show them. Each given step stores an account or a
// progress through its repository, and the when step runs execute(). Each
// when step starts from empty tables. A then step fails when no when step
// ran.
export class GetGlobalLeaderboardIntegrationTestApi {
  private readonly stored: StoredProgress;
  private readonly arrangements = new Arrangements();
  private readonly outcome = new WhenOutcome<Result<GlobalLeaderboard, never>>();
  private gameId: GameId | undefined;

  constructor(private readonly db: PersistenceDatabase) {
    this.stored = new StoredProgress(db);
    this.arrangements.add(() => this.stored.empty());
  }

  // Player n has an account and no progress. The account is named username,
  // or player<n> when the test names none.
  givenAnAccount(player: number, username?: string): this {
    this.arrangements.add(() => this.stored.addAccount(player, username));
    return this;
  }

  // Player n stored this progress in the game. A player with no account
  // gets the account player<n> first.
  givenTheProgress(player: number, gameId: string, played: PlayedGame): this {
    this.arrangements.add(() => this.stored.addProgress(player, gameId, played));
    return this;
  }

  async whenReadingTheBoardsOf(gameId: string): Promise<this> {
    await this.arrangements.run();
    const game = ProgressMother.gameId(gameId);
    this.gameId = game;
    const useCase = new GetGlobalLeaderboardUseCase(new DrizzleLeaderboardReader(this.db));
    await this.outcome.record(() => useCase.execute(game));
    return this;
  }

  // Both boards of the game of the query hold these rows, in this order and
  // with these ranks. The test states each row, so a wrong row fails.
  thenTheBoardsAre(rows: StoredGlobalRows): void {
    const answer = this.outcome.value();
    expect(
      answer.ok
        ? {
            gameId: answer.value.gameId,
            highScores: rowsOf(answer.value.highScores, (score) => ({
              score: receiveValueOf(score),
            })),
            standings: rowsOf(answer.value.standings, standingTotalsOf),
          }
        : answer,
    ).toEqual({
      gameId: this.gameId,
      highScores: (rows.highScores ?? []).map(({ rank, player, username, score }) => ({
        rank,
        ...playerOf(player, username),
        score,
      })),
      standings: (rows.standings ?? []).map((row) => ({
        rank: row.rank,
        ...playerOf(row.player, row.username),
        ...BoardMother.standingTotals(row),
      })),
    });
  }
}

// The userId and the username of player n, as the board delivers them.
function playerOf(n: number, username?: string): { userId: string; username: string } {
  return { userId: testUserId(n), username: username ?? BoardMother.usernameText(n) };
}
