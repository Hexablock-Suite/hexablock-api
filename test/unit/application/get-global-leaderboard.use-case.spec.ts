import { GetGlobalLeaderboardTestApi } from '../../support/testing-api/get-global-leaderboard.test-api.js';

// API-FR-03. The reader only filters, and the fold of Standing.of() adds the
// results of each player up. The domain ranks each board:
// the use case builds RankedBoard.of() with the rows of the reader and
// orders nothing (decision of #83). These cases pin the order of each board,
// the rank of each row and the shared rank of a tie through the use case
// (#255). Each then step states the rows of the board, with their ranks.
describe('GetGlobalLeaderboardUseCase (API-FR-03)', () => {
  let boards: GetGlobalLeaderboardTestApi;

  beforeEach(() => {
    boards = new GetGlobalLeaderboardTestApi();
  });

  // The higher score wins (S3-03). The userId order differs from the board
  // order, so the order of a tie cannot make the test pass.
  it('should_rank_the_higher_score_first_when_the_reader_gives_the_scores_in_no_order', async () => {
    boards.givenTheReaderGives({
      highScores: [
        { player: 1, score: 80 },
        { player: 2, score: 2048 },
        { player: 3, score: 120 },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-lines');

    boards.thenTheBoardsAre({
      highScores: [
        { rank: 1, player: 2, score: 2048 },
        { rank: 2, player: 3, score: 120 },
        { rank: 3, player: 1, score: 80 },
      ],
    });
  });

  // The reader filters by the game of the query, so the use case asks it for
  // each global board of that game (LDB-15).
  it('should_ask_the_reader_for_both_boards_of_the_game_when_the_boards_of_a_game_are_read', async () => {
    await boards.whenReadingTheBoardsOf('hexa-lines');

    boards.thenTheReaderWasAskedOnceForEachBoardOfTheGame();
  });

  // S3-03: more total stars wins, then more levels completed, then fewer
  // total moves, then less total time. Each row is one step of the order:
  // the two standings are equal before that step, and the better one loses
  // on every later total. The reader gives the worse standing first, and
  // the better player has the higher userId, so neither the order of the
  // reader nor the order of a tie can make a row pass.
  it.each([
    // More stars wins over fewer levels, more moves and more time.
    [
      { stars: 5, levels: 1, moves: 90, elapsedMs: 900_000 },
      { stars: 4, levels: 3, moves: 10, elapsedMs: 10_000 },
    ],
    // On equal stars, more levels wins over more moves and more time.
    [
      { stars: 5, levels: 3, moves: 90, elapsedMs: 900_000 },
      { stars: 5, levels: 2, moves: 10, elapsedMs: 10_000 },
    ],
    // On equal stars and levels, fewer moves wins over more time.
    [
      { stars: 5, levels: 2, moves: 30, elapsedMs: 900_000 },
      { stars: 5, levels: 2, moves: 31, elapsedMs: 10_000 },
    ],
    // On equal stars, levels and moves, less time wins.
    [
      { stars: 5, levels: 2, moves: 30, elapsedMs: 59_999 },
      { stars: 5, levels: 2, moves: 30, elapsedMs: 60_000 },
    ],
  ])(
    'should_rank_more_stars_then_more_levels_then_fewer_moves_then_less_time_first_when_the_reader_gives_two_standings',
    async (better, worse) => {
      boards.givenTheReaderGives({
        standings: [
          { player: 1, ...worse },
          { player: 2, ...better },
        ],
      });

      await boards.whenReadingTheBoardsOf('hexa-fit');

      boards.thenTheBoardsAre({
        standings: [
          { rank: 1, player: 2, ...better },
          { rank: 2, player: 1, ...worse },
        ],
      });
    },
  );

  // A full tie ranks neither player first. The rank of a row is 1 plus the
  // number of rows that are strictly better, so the tied rows share a rank
  // and the next rank skips: 1, 1, 3 (decision of #83, #195).
  it('should_share_a_rank_and_skip_the_next_rank_when_two_high_scores_tie', async () => {
    boards.givenTheReaderGives({
      highScores: [
        { player: 3, score: 80 },
        { player: 1, score: 120 },
        { player: 2, score: 120 },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-lines');

    boards.thenTheBoardsAre({
      highScores: [
        { rank: 1, player: 1, score: 120 },
        { rank: 1, player: 2, score: 120 },
        { rank: 3, player: 3, score: 80 },
      ],
    });
  });

  // Two standings tie only when their four totals are equal. The tied rows
  // share a rank below a better row too.
  it('should_share_a_rank_when_two_standings_tie_fully', async () => {
    boards.givenTheReaderGives({
      standings: [
        { player: 2, stars: 5, levels: 2, moves: 20, elapsedMs: 50_000 },
        { player: 3, stars: 5, levels: 2, moves: 20, elapsedMs: 50_000 },
        { player: 1, stars: 9, levels: 3, moves: 40, elapsedMs: 90_000 },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-lines');

    boards.thenTheBoardsAre({
      standings: [
        { rank: 1, player: 1, stars: 9, levels: 3, moves: 40, elapsedMs: 90_000 },
        { rank: 2, player: 2, stars: 5, levels: 2, moves: 20, elapsedMs: 50_000 },
        { rank: 2, player: 3, stars: 5, levels: 2, moves: 20, elapsedMs: 50_000 },
      ],
    });
  });

  // Tied rows come out by userId ascending (LDB-10). The reader gives them by
  // userId descending, so the order of the reader cannot make a row pass.
  it.each([
    {
      given: {
        highScores: [
          { player: 2, score: 120 },
          { player: 1, score: 120 },
        ],
      },
      ranked: {
        highScores: [
          { rank: 1, player: 1, score: 120 },
          { rank: 1, player: 2, score: 120 },
        ],
      },
    },
    {
      given: {
        standings: [
          { player: 3, stars: 5, levels: 2, moves: 20, elapsedMs: 50_000 },
          { player: 2, stars: 5, levels: 2, moves: 20, elapsedMs: 50_000 },
        ],
      },
      ranked: {
        standings: [
          { rank: 1, player: 2, stars: 5, levels: 2, moves: 20, elapsedMs: 50_000 },
          { rank: 1, player: 3, stars: 5, levels: 2, moves: 20, elapsedMs: 50_000 },
        ],
      },
    },
  ])(
    'should_list_tied_players_by_user_id_when_the_reader_gives_them_in_another_order',
    async ({ given, ranked }) => {
      boards.givenTheReaderGives(given);

      await boards.whenReadingTheBoardsOf('hexa-lines');

      boards.thenTheBoardsAre(ranked);
    },
  );

  // The totals of a standing add up the stars, the moves and the time of
  // every level result of the player (S3-03), also a result with 0 stars,
  // which still counts its level as completed. The reader gives the results
  // of each player, and the fold of the domain adds them up (#330).
  it('should_add_up_the_stars_levels_moves_and_time_of_each_player_when_the_reader_gives_their_level_results', async () => {
    boards.givenTheReaderGives({
      standings: [
        {
          player: 1,
          results: [
            { stars: 3, moves: 12, elapsedMs: 40_000 },
            { stars: 2, moves: 20, elapsedMs: 60_000 },
          ],
        },
        { player: 2, results: [{ stars: 0, moves: 5, elapsedMs: 10_000 }] },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      standings: [
        { rank: 1, player: 1, stars: 5, levels: 2, moves: 32, elapsedMs: 100_000 },
        { rank: 2, player: 2, stars: 0, levels: 1, moves: 5, elapsedMs: 10_000 },
      ],
    });
  });

  // A standing ranks a player who completed at least one level of the game.
  // A player whose entry arrives with no level result completed no level, so
  // the standings leave the player out (S3-03, LDB-12, #330).
  it('should_leave_a_player_out_of_the_standings_when_the_player_arrives_with_no_level_result', async () => {
    boards.givenTheReaderGives({
      standings: [
        { player: 1, results: [{ stars: 2, moves: 10, elapsedMs: 40_000 }] },
        { player: 2, results: [] },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      standings: [{ rank: 1, player: 1, stars: 2, levels: 1, moves: 10, elapsedMs: 40_000 }],
    });
  });

  // The standings rank by the added totals of each player, not by the best
  // single result: the player with more levels of fewer stars each adds more
  // stars in total and ranks first, though every one of their results has
  // fewer stars than the best result of the other player (S3-03, #330).
  it('should_rank_by_the_added_totals_when_one_player_has_more_levels_with_fewer_stars_each', async () => {
    boards.givenTheReaderGives({
      standings: [
        {
          player: 1,
          results: [
            { stars: 1, moves: 10, elapsedMs: 40_000 },
            { stars: 1, moves: 10, elapsedMs: 40_000 },
            { stars: 1, moves: 10, elapsedMs: 40_000 },
          ],
        },
        {
          player: 2,
          results: [
            { stars: 0, moves: 5, elapsedMs: 20_000 },
            { stars: 2, moves: 4, elapsedMs: 20_000 },
          ],
        },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      standings: [
        { rank: 1, player: 1, stars: 3, levels: 3, moves: 30, elapsedMs: 120_000 },
        { rank: 2, player: 2, stars: 2, levels: 2, moves: 9, elapsedMs: 40_000 },
      ],
    });
  });

  // LDB-22 (S3-03): the standings rank by the totals of the level results
  // alone. The player with the higher high score has fewer stars, so that
  // player ranks second in the standings and first on the board of scores.
  it('should_rank_the_standings_without_the_high_score_when_the_player_with_the_higher_score_has_fewer_stars', async () => {
    boards.givenTheReaderGives({
      highScores: [
        { player: 1, score: 9_000 },
        { player: 2, score: 10 },
      ],
      standings: [
        { player: 1, stars: 1, levels: 1 },
        { player: 2, stars: 3, levels: 1 },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      highScores: [
        { rank: 1, player: 1, score: 9_000 },
        { rank: 2, player: 2, score: 10 },
      ],
      standings: [
        { rank: 1, player: 2, stars: 3, levels: 1 },
        { rank: 2, player: 1, stars: 1, levels: 1 },
      ],
    });
  });

  // The added time of a player is a total. A total outside the safe
  // non-negative integers is a defect of the code, and the read refuses the
  // standings with it, as the position of a row of a board does (#195): two
  // times of 8 000 000 000 000 000 ms each exceed the safe integers when
  // they add up (#330).
  it('should_reject_the_standings_when_the_added_time_of_a_player_is_not_a_safe_integer', async () => {
    boards.givenTheReaderGives({
      standings: [
        {
          player: 1,
          results: [
            { stars: 1, moves: 1, elapsedMs: 8_000_000_000_000_000 },
            { stars: 1, moves: 1, elapsedMs: 8_000_000_000_000_000 },
          ],
        },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheReadRefusesTheTotal();
  });

  // The largest time that a level result can hold adds up with itself: the
  // total 4294967294 stays a safe integer, so the read gives the standings
  // (#330).
  it('should_add_up_the_times_when_each_one_is_the_largest_incoming_time', async () => {
    boards.givenTheReaderGives({
      standings: [
        {
          player: 1,
          results: [
            { stars: 1, moves: 1, elapsedMs: 2_147_483_647 },
            { stars: 1, moves: 1, elapsedMs: 2_147_483_647 },
          ],
        },
      ],
    });

    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({
      standings: [{ rank: 1, player: 1, stars: 2, levels: 2, moves: 2, elapsedMs: 4_294_967_294 }],
    });
  });

  // A board lists only the players who have a result to rank (decision of
  // #82). An empty board is a board, not a failure. Any gameId has a global
  // board (decision 5), so the read never fails.
  it('should_give_empty_global_boards_and_succeed_when_the_reader_has_no_entries', async () => {
    await boards.whenReadingTheBoardsOf('hexa-fit');

    boards.thenTheBoardsAre({});
  });

  // GetGlobalLeaderboard binds UseCase, so LoggingAspect wraps it under its
  // own name (decisions 7 and 10). The use case holds no logging code.
  it('should_log_get_global_leaderboard_success_and_return_the_board_unchanged_when_logging_aspect_wraps_it', async () => {
    boards.givenTheReaderGives({ highScores: [{ player: 1, score: 120 }] });

    await boards.whenReadingTheBoardsThroughTheLoggingAspect('hexa-lines');

    boards.thenTheBoardsAre({ highScores: [{ rank: 1, player: 1, score: 120 }] });
    boards.thenTheLogEntriesAre([
      { useCase: 'GetGlobalLeaderboard', outcome: 'success', elapsedMs: 0 },
    ]);
  });
});
