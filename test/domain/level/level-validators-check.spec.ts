import { levelExample } from '../../support/level-format.js';
import { LevelMother } from '../../support/object-mother/level-mother.js';
import { LevelValidatorsTestApi } from '../../support/testing-api/level-validators.test-api.js';

// The rules of a level enter through the domain service (#255): check()
// picks the LevelValidator of the game, and the LevelValidator reads the section as it
// arrives. FitLevelValidator and SortLevelValidator hold no rule, so these
// cases never call a LevelValidator, a section, a part of a section or a topology
// alone. The registry holds the LevelValidators and the topologies that the
// composition root registers: Fit on hex, square and triangle, and Sort.
// Each case gives the incoming levels of the Object Mother and reads the
// answer of the service, or the level that it builds.
describe('LevelValidators.check() and the Fit section', () => {
  let validators: LevelValidatorsTestApi;

  beforeEach(() => {
    validators = new LevelValidatorsTestApi().givenTheFitAndTheSortLevelValidators();
  });

  it('should_return_invalid_section_when_the_raw_fit_section_is_null', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevel(null)]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  it('should_return_invalid_section_when_the_raw_fit_section_is_an_empty_list', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevel([])]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  it('should_return_invalid_section_when_the_raw_fit_section_is_a_text', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevel('section')]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  it('should_return_invalid_section_when_the_raw_fit_section_has_a_fifth_field', async () => {
    const { section } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([LevelMother.fitLevel({ ...section, extra: true })]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  it('should_return_invalid_section_when_the_raw_fit_section_is_a_sort_section', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevel(LevelMother.sortSection())]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  // Each field gives its own problem, so the border can name the field.
  it('should_return_invalid_figure_when_the_fit_figure_is_missing', async () => {
    const { pieces, witness, stars } = LevelMother.fitParts().section;

    await validators.whenCheckingTheLevels([LevelMother.fitLevel({ pieces, witness, stars })]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_pieces_when_the_fit_pieces_are_missing', async () => {
    const { figure, witness, stars } = LevelMother.fitParts().section;

    await validators.whenCheckingTheLevels([LevelMother.fitLevel({ figure, witness, stars })]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_witness_when_the_fit_witness_is_missing', async () => {
    const { figure, pieces, stars } = LevelMother.fitParts().section;

    await validators.whenCheckingTheLevels([LevelMother.fitLevel({ figure, pieces, stars })]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_stars_when_the_fit_stars_are_missing', async () => {
    const { figure, pieces, witness } = LevelMother.fitParts().section;

    await validators.whenCheckingTheLevels([LevelMother.fitLevel({ figure, pieces, witness })]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_figure_when_the_fit_figure_is_an_empty_list', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevelWith({ figure: [] })]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_pieces_when_the_fit_pieces_are_an_empty_list', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevelWith({ pieces: [] })]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_witness_when_the_fit_witness_is_an_empty_list', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevelWith({ witness: [] })]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_stars_when_the_fit_stars_are_an_empty_list', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevelWith({ stars: [] })]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  // A cell is a list of one safe integer or more. The figure gives the code
  // of its field, not the code of the cell (decision 11, #223).
  it('should_return_invalid_figure_when_a_fit_cell_is_an_empty_list', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure.slice(0, -1), []] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_fit_cell_has_a_decimal_value', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure.slice(0, -1), [1.5, 0]] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_fit_cell_has_a_text_value', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure.slice(0, -1), ['0', 0]] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_fit_cell_has_a_nan_value', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure.slice(0, -1), [Number.NaN, 0]] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_fit_cell_exceeds_the_safe_integers', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure.slice(0, -1), [2 ** 53, 0]] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_fit_cell_is_a_text', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure.slice(0, -1), '0,0'] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_fit_cell_is_null', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure.slice(0, -1), null] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_fit_cell_is_an_object', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure.slice(0, -1), {}] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  // A piece is { id, cells }: a non-blank text and a list of one cell or more.
  it('should_return_invalid_pieces_when_a_fit_piece_has_an_extra_field', async () => {
    const { pieceA, pieceB, pieceC, placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        pieces: [pieceA, pieceB, { ...pieceC, extra: 1 }],
        witness: [placeA, placeB],
      }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_fit_piece_has_no_id', async () => {
    const { pieceA, pieceB, pieceC, placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        pieces: [pieceA, pieceB, { cells: pieceC.cells }],
        witness: [placeA, placeB],
      }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_fit_piece_has_an_empty_list_of_cells', async () => {
    const { pieceA, pieceB, pieceC, placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        pieces: [pieceA, pieceB, { ...pieceC, cells: [] }],
        witness: [placeA, placeB],
      }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_fit_piece_cell_has_a_text_value', async () => {
    const { pieceA, pieceB, pieceC, placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        pieces: [pieceA, pieceB, { ...pieceC, cells: [[0, 'x']] }],
        witness: [placeA, placeB],
      }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_fit_piece_id_is_empty', async () => {
    const { pieceA, pieceB, pieceC, placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        pieces: [pieceA, pieceB, { ...pieceC, id: '' }],
        witness: [placeA, placeB],
      }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_fit_piece_id_is_blank', async () => {
    const { pieceA, pieceB, pieceC, placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        pieces: [pieceA, pieceB, { ...pieceC, id: '   ' }],
        witness: [placeA, placeB],
      }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_fit_piece_id_is_a_number', async () => {
    const { pieceA, pieceB, pieceC, placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        pieces: [pieceA, pieceB, { ...pieceC, id: 7 }],
        witness: [placeA, placeB],
      }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_fit_piece_id_is_null', async () => {
    const { pieceA, pieceB, pieceC, placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        pieces: [pieceA, pieceB, { ...pieceC, id: null }],
        witness: [placeA, placeB],
      }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_fit_piece_is_a_text', async () => {
    const { pieceA, pieceB, placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ pieces: [pieceA, pieceB, 'c'], witness: [placeA, placeB] }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  // An entry is { piece, rotation, at }: a piece id, a safe integer of steps
  // and a cell.
  it('should_return_invalid_witness_when_a_fit_entry_is_a_text', async () => {
    const { placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, 'c@1,1'] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_has_an_extra_field', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, mirrored: false }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_piece_is_empty', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, piece: '' }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_piece_is_blank', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, piece: '   ' }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_piece_is_a_number', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, piece: 7 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_offset_is_an_empty_list', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, at: [] }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_rotation_is_a_decimal', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, rotation: 0.5 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_rotation_is_a_text', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, rotation: '1' }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_rotation_is_nan', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, rotation: Number.NaN }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_rotation_exceeds_the_safe_integers', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, rotation: 2 ** 53 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_fit_entry_rotation_is_null', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, rotation: null }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  // A Fit star is { maxMoves, maxElapsedMs }, two non-negative safe
  // integers. Moves.of() and ElapsedTime.ofMs() return a failed Result for a
  // negative limit (#103), so a bad level file never gives a server error. A
  // throw of the service records as a rejection of the when step, so the
  // then step of the answers fails on it.
  it('should_return_invalid_stars_without_a_throw_when_a_fit_threshold_has_no_elapsed_limit', async () => {
    const threshold = { maxMoves: 8, maxElapsedMs: 60000 };

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ stars: [threshold, { maxMoves: 8 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_fit_threshold_has_an_extra_field', async () => {
    const threshold = { maxMoves: 8, maxElapsedMs: 60000 };

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ stars: [threshold, { ...threshold, extra: 1 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_fit_threshold_moves_limit_is_negative', async () => {
    const threshold = { maxMoves: 8, maxElapsedMs: 60000 };

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ stars: [threshold, { ...threshold, maxMoves: -1 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_fit_threshold_moves_limit_is_a_decimal', async () => {
    const threshold = { maxMoves: 8, maxElapsedMs: 60000 };

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ stars: [threshold, { ...threshold, maxMoves: 1.5 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_fit_threshold_moves_limit_is_a_text', async () => {
    const threshold = { maxMoves: 8, maxElapsedMs: 60000 };

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ stars: [threshold, { ...threshold, maxMoves: '8' }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_fit_threshold_elapsed_limit_is_negative', async () => {
    const threshold = { maxMoves: 8, maxElapsedMs: 60000 };

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ stars: [threshold, { ...threshold, maxElapsedMs: -1 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_fit_threshold_elapsed_limit_is_a_text', async () => {
    const threshold = { maxMoves: 8, maxElapsedMs: 60000 };

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ stars: [threshold, { ...threshold, maxElapsedMs: '60000' }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  // A limit of 0 is a valid limit: 0 moves and 0 ms are non-negative.
  it('should_build_the_level_when_the_limits_of_a_fit_threshold_are_zero', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ stars: [{ maxMoves: 0, maxElapsedMs: 0 }] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_return_invalid_stars_when_the_max_elapsed_ms_of_a_fit_threshold_is_a_decimal', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ stars: [{ maxMoves: 8, maxElapsedMs: 1.5 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  // Decision 6: the LevelValidator finds the Topology of the level with
  // TopologyId.equals(). A topology with no entry has no rotation steps, so
  // A5 cannot run.
  it('should_return_unknown_topology_when_the_composition_root_knows_no_cube_topology', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevel(undefined, 'cube')]);

    validators.thenTheAnswersAre(['unknown-topology']);
  });

  it('should_return_unknown_topology_when_the_composition_root_knows_no_hex_2_topology', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevel(undefined, 'hex-2')]);

    validators.thenTheAnswersAre(['unknown-topology']);
  });

  // A cell of hex, square and triangle has two values. A coordinate with
  // another length is a valid Coordinate but not a cell, so its field is wrong.
  it('should_return_invalid_figure_when_a_hex_figure_cell_has_three_values', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { ...cell, figure: [0, 0, 0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_hex_figure_cell_has_one_value', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { ...cell, figure: [0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_pieces_when_a_hex_piece_cell_has_three_values', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { ...cell, cell: [0, 0, 0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_hex_piece_cell_has_one_value', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { ...cell, cell: [0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_witness_when_a_hex_witness_offset_has_three_values', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { ...cell, at: [0, 0, 0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_hex_witness_offset_has_one_value', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([LevelMother.oneCellLevel('hex', { ...cell, at: [0] })]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_figure_when_a_square_figure_cell_has_three_values', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { ...cell, figure: [0, 0, 0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_square_figure_cell_has_one_value', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { ...cell, figure: [0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_pieces_when_a_square_piece_cell_has_three_values', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { ...cell, cell: [0, 0, 0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_square_piece_cell_has_one_value', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { ...cell, cell: [0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_witness_when_a_square_witness_offset_has_three_values', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { ...cell, at: [0, 0, 0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_square_witness_offset_has_one_value', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { ...cell, at: [0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_figure_when_a_triangle_figure_cell_has_three_values', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', { ...cell, figure: [0, 0, 0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_figure_when_a_triangle_figure_cell_has_one_value', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', { ...cell, figure: [0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-figure']);
  });

  it('should_return_invalid_pieces_when_a_triangle_piece_cell_has_three_values', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', { ...cell, cell: [0, 0, 0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_pieces_when_a_triangle_piece_cell_has_one_value', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', { ...cell, cell: [0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-pieces']);
  });

  it('should_return_invalid_witness_when_a_triangle_witness_offset_has_three_values', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', { ...cell, at: [0, 0, 0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  it('should_return_invalid_witness_when_a_triangle_witness_offset_has_one_value', async () => {
    const cell = { cell: [0, 0], rotation: 0, at: [0, 0], figure: [0, 0] };

    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', { ...cell, at: [0] }),
    ]);

    validators.thenTheAnswersAre(['invalid-witness']);
  });

  // The trap of A5: equal areas are necessary but not enough. Each level here
  // has pieces of 6 cells and a figure of 6 cells.
  it('should_return_inexact_witness_when_a_piece_keeps_a_cell_outside_the_figure', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      // b keeps its cells [2, 0] and [3, 0]: [3, 0] lies outside, and [2, 1] stays open.
      LevelMother.fitLevelWith({ witness: [placeA, { ...placeB, rotation: 0 }, placeC] }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_a_piece_lies_on_another_piece', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      // c lies on [0, 0], a cell of a, and [1, 1] stays open.
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, at: [0, 0] }] }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_a_piece_turns_onto_another_piece', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      // b turns two steps to [2, 0] and [1, 1], a cell of c.
      LevelMother.fitLevelWith({ witness: [placeA, { ...placeB, rotation: 2 }, placeC] }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_a_piece_turns_a_cell_outside_the_figure', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      // b turns one step the other way to [2, 0] and [3, -1], outside the figure.
      LevelMother.fitLevelWith({ witness: [placeA, { ...placeB, rotation: -1 }, placeC] }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  // c lies on [0, 0], a cell of a. The areas stay equal, and [1, 1] stays open.
  it('should_return_inexact_witness_when_two_pieces_overlap', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, at: [0, 0] }] }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  // c lies on [3, 0], outside the figure. The areas stay equal, and [1, 1]
  // stays open.
  it('should_return_inexact_witness_when_a_piece_covers_a_cell_outside_the_figure', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, at: [3, 0] }] }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  // With equal areas, a cell stays empty only when another cell is covered
  // twice or lies outside. So a witness that leaves a cell empty and breaks
  // nothing else covers a smaller area. The witness of the example covers
  // its six cells, and the seventh cell [3, 1] stays empty.
  it('should_return_unequal_area_when_the_pieces_leave_a_cell_of_the_figure_empty', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure, [3, 1]] }),
    ]);

    validators.thenTheAnswersAre(['unequal-area']);
  });

  // A5 turns a piece and never mirrors it. The figure is the mirror image of
  // the one piece: [q, r] mirrors to [r, q]. The piece has no mirror
  // symmetry, so no turn of the piece covers the figure.
  it('should_return_inexact_witness_when_only_a_mirrored_piece_would_cover_the_figure_at_rotation_0', async () => {
    const cells = [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ];
    const figure = cells.map(([q, r]) => [r, q]);

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        figure,
        pieces: [{ id: 'a', cells }],
        witness: [{ piece: 'a', rotation: 0, at: [0, 0] }],
      }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_only_a_mirrored_piece_would_cover_the_figure_at_rotation_1', async () => {
    const cells = [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ];
    const figure = cells.map(([q, r]) => [r, q]);

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        figure,
        pieces: [{ id: 'a', cells }],
        witness: [{ piece: 'a', rotation: 1, at: [0, 0] }],
      }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_only_a_mirrored_piece_would_cover_the_figure_at_rotation_2', async () => {
    const cells = [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ];
    const figure = cells.map(([q, r]) => [r, q]);

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        figure,
        pieces: [{ id: 'a', cells }],
        witness: [{ piece: 'a', rotation: 2, at: [0, 0] }],
      }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_only_a_mirrored_piece_would_cover_the_figure_at_rotation_3', async () => {
    const cells = [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ];
    const figure = cells.map(([q, r]) => [r, q]);

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        figure,
        pieces: [{ id: 'a', cells }],
        witness: [{ piece: 'a', rotation: 3, at: [0, 0] }],
      }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_only_a_mirrored_piece_would_cover_the_figure_at_rotation_4', async () => {
    const cells = [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ];
    const figure = cells.map(([q, r]) => [r, q]);

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        figure,
        pieces: [{ id: 'a', cells }],
        witness: [{ piece: 'a', rotation: 4, at: [0, 0] }],
      }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_only_a_mirrored_piece_would_cover_the_figure_at_rotation_5', async () => {
    const cells = [
      [0, 0],
      [1, 0],
      [2, 0],
      [2, 1],
    ];
    const figure = cells.map(([q, r]) => [r, q]);

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        figure,
        pieces: [{ id: 'a', cells }],
        witness: [{ piece: 'a', rotation: 5, at: [0, 0] }],
      }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  // The witness is the solution of the designer: it places each piece once.
  // An entry names a piece by its id, as written.
  it('should_return_inexact_witness_when_an_entry_names_a_piece_the_level_does_not_have', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      // An entry names a piece that the level does not have.
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, piece: 'z' }] }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_an_entry_names_a_piece_by_its_capitals', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      // An entry names C, and the level has c.
      LevelMother.fitLevelWith({ witness: [placeA, placeB, { ...placeC, piece: 'C' }] }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_a_piece_is_placed_twice', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      // c is placed twice.
      LevelMother.fitLevelWith({
        witness: [placeA, placeB, placeC, { ...placeC, at: [3, 0] }],
      }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_a_piece_is_never_placed', async () => {
    const { placeA, placeB } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      // c is never placed.
      LevelMother.fitLevelWith({ witness: [placeA, placeB] }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  it('should_return_inexact_witness_when_two_pieces_share_an_id', async () => {
    const { pieceA, pieceB, pieceC, placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      // Two pieces have the id a, so the entry a names two pieces.
      LevelMother.fitLevelWith({
        pieces: [pieceA, pieceB, { ...pieceC, id: 'a' }],
        witness: [placeA, placeB, { ...placeC, piece: 'a' }],
      }),
    ]);

    validators.thenTheAnswersAre(['inexact-witness']);
  });

  // A5: the areas of the pieces add up to the area of the figure. A cell that
  // the figure lists twice counts twice.
  it('should_return_unequal_area_when_the_figure_has_an_extra_cell', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure, [3, 0]] }),
    ]);

    validators.thenTheAnswersAre(['unequal-area']);
  });

  it('should_return_unequal_area_when_the_figure_lists_a_cell_twice', async () => {
    const { figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ figure: [...figure, [0, 0]] }),
    ]);

    validators.thenTheAnswersAre(['unequal-area']);
  });

  it('should_return_unequal_area_when_a_piece_has_fewer_cells_than_the_figure_needs', async () => {
    const { pieceA, pieceB, pieceC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        pieces: [
          pieceA,
          pieceB,
          {
            ...pieceC,
            cells: [
              [0, 0],
              [1, 0],
            ],
          },
        ],
      }),
    ]);

    validators.thenTheAnswersAre(['unequal-area']);
  });

  // A rotation counts steps of the topology: six steps make a full turn on
  // hex, and a negative count turns the other way. So 7, -5 and the largest
  // safe integer turn b as one step does, and no rotation runs a long loop.
  it('should_build_the_level_when_a_piece_turns_seven_steps', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, { ...placeB, rotation: 7 }, placeC] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_build_the_level_when_a_piece_turns_five_steps_the_other_way', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({ witness: [placeA, { ...placeB, rotation: -5 }, placeC] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_build_the_level_when_a_piece_turns_the_largest_safe_integer_of_steps', async () => {
    const { placeA, placeB, placeC } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([
      LevelMother.fitLevelWith({
        witness: [placeA, { ...placeB, rotation: Number.MAX_SAFE_INTEGER }, placeC],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });
});

describe('LevelValidators.check() and the Sort section', () => {
  let validators: LevelValidatorsTestApi;

  beforeEach(() => {
    validators = new LevelValidatorsTestApi().givenTheFitAndTheSortLevelValidators();
  });

  it('should_return_invalid_section_when_the_raw_sort_section_is_null', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevel(null)]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  it('should_return_invalid_section_when_the_raw_sort_section_is_an_empty_list', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevel([])]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  it('should_return_invalid_section_when_the_raw_sort_section_is_a_text', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevel('section')]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  it('should_return_invalid_section_when_the_raw_sort_section_has_a_fifth_field', async () => {
    const section = LevelMother.sortSection();

    await validators.whenCheckingTheLevels([LevelMother.sortLevel({ ...section, extra: true })]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  it('should_return_invalid_section_when_the_raw_sort_section_is_a_fit_section', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevel(LevelMother.fitParts().section)]);

    validators.thenTheAnswersAre(['invalid-section']);
  });

  // Each field gives its own problem, so the border can name the field.
  it('should_return_invalid_radius_when_the_sort_radius_is_missing', async () => {
    const { goals, source, stars } = LevelMother.sortSection();

    await validators.whenCheckingTheLevels([LevelMother.sortLevel({ goals, source, stars })]);

    validators.thenTheAnswersAre(['invalid-radius']);
  });

  it('should_return_invalid_goals_when_the_sort_goals_are_missing', async () => {
    const { radius, source, stars } = LevelMother.sortSection();

    await validators.whenCheckingTheLevels([LevelMother.sortLevel({ radius, source, stars })]);

    validators.thenTheAnswersAre(['invalid-goals']);
  });

  it('should_return_invalid_source_when_the_sort_source_is_missing', async () => {
    const { radius, goals, stars } = LevelMother.sortSection();

    await validators.whenCheckingTheLevels([LevelMother.sortLevel({ radius, goals, stars })]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_stars_when_the_sort_stars_are_missing', async () => {
    const { radius, goals, source } = LevelMother.sortSection();

    await validators.whenCheckingTheLevels([LevelMother.sortLevel({ radius, goals, source })]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_radius_when_the_sort_radius_is_0', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ radius: 0 })]);

    validators.thenTheAnswersAre(['invalid-radius']);
  });

  it('should_return_invalid_radius_when_the_sort_radius_is_negative', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ radius: -1 })]);

    validators.thenTheAnswersAre(['invalid-radius']);
  });

  it('should_return_invalid_radius_when_the_sort_radius_is_a_decimal', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ radius: 1.5 })]);

    validators.thenTheAnswersAre(['invalid-radius']);
  });

  it('should_return_invalid_radius_when_the_sort_radius_is_a_text', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ radius: '2' })]);

    validators.thenTheAnswersAre(['invalid-radius']);
  });

  it('should_return_invalid_radius_when_the_sort_radius_is_nan', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ radius: Number.NaN })]);

    validators.thenTheAnswersAre(['invalid-radius']);
  });

  it('should_return_invalid_radius_when_the_sort_radius_exceeds_the_safe_integers', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ radius: 2 ** 53 })]);

    validators.thenTheAnswersAre(['invalid-radius']);
  });

  it('should_build_the_level_when_the_sort_radius_is_1', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ radius: 1 })]);

    validators.thenTheAnswersAre(['ok']);
  });

  // A goal of 0 wins before the first move (app D21), so the goal is 1 or more.
  it('should_return_invalid_goals_when_the_sort_goal_is_0', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ goals: 0 })]);

    validators.thenTheAnswersAre(['invalid-goals']);
  });

  it('should_return_invalid_goals_when_the_sort_goal_is_negative', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ goals: -1 })]);

    validators.thenTheAnswersAre(['invalid-goals']);
  });

  it('should_return_invalid_goals_when_the_sort_goal_is_a_decimal', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ goals: 1.5 })]);

    validators.thenTheAnswersAre(['invalid-goals']);
  });

  it('should_return_invalid_goals_when_the_sort_goal_is_a_text', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ goals: '3' })]);

    validators.thenTheAnswersAre(['invalid-goals']);
  });

  it('should_return_invalid_goals_when_the_sort_goal_is_nan', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ goals: Number.NaN })]);

    validators.thenTheAnswersAre(['invalid-goals']);
  });

  it('should_return_invalid_goals_when_the_sort_goal_exceeds_the_safe_integers', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ goals: 2 ** 53 })]);

    validators.thenTheAnswersAre(['invalid-goals']);
  });

  it('should_build_the_level_when_the_sort_goal_is_1', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ goals: 1 })]);

    validators.thenTheAnswersAre(['ok']);
  });

  // A level picks one of the two kinds of source (app A4). A broken seed,
  // color or stack gives the code of the field (decision 11, #223).
  it('should_return_invalid_source_when_the_raw_source_is_null', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ source: null })]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_the_raw_source_mixes_a_seed_with_stacks', async () => {
    const seeded = { seed: 7, colors: ['red', 'green'] };
    const fixed = { stacks: [['red', 'red', 'blue'], ['green'], ['blue', 'green']] };

    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { ...seeded, ...fixed } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_has_no_colors', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ source: { seed: 7 } })]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_has_an_empty_list_of_colors', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: 7, colors: [] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_has_an_empty_color', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: 7, colors: ['red', ''] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_has_a_blank_color', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: 7, colors: ['red', '  '] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_has_a_number_as_a_color', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: 7, colors: ['red', 3] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_has_a_null_color', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: 7, colors: ['red', null] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_has_a_negative_seed', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: -1, colors: ['red', 'green'] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_seed_exceeds_32_bits', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: 4294967296, colors: ['red', 'green'] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_seed_is_a_decimal', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: 1.5, colors: ['red', 'green'] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_seed_is_a_text', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: '7', colors: ['red', 'green'] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_seeded_source_seed_is_nan', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: Number.NaN, colors: ['red', 'green'] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_fixed_source_has_an_empty_list_of_stacks', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ source: { stacks: [] } })]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_fixed_source_has_an_empty_stack', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { stacks: [['red'], []] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  it('should_return_invalid_source_when_a_fixed_source_has_a_number_in_a_stack', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { stacks: [['red', 4]] } }),
    ]);

    validators.thenTheAnswersAre(['invalid-source']);
  });

  // The seeds of the app are the unsigned 32-bit integers.
  it('should_build_the_level_when_the_source_is_seeded_from_0', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: 0, colors: ['red'] } }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_build_the_level_when_the_source_is_seeded_from_4294967295', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ source: { seed: 4294967295, colors: ['red'] } }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_build_the_level_when_the_source_is_a_fixed_list_of_stacks', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({
        source: { stacks: [['red', 'red', 'blue'], ['green'], ['blue', 'green']] },
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  // A Sort star is { maxMoves }, a non-negative safe integer. Moves.of()
  // returns a failed Result for a negative limit (#103), so a bad level file
  // never gives a server error. A throw of the service records as a
  // rejection of the when step, so the then step of the answers fails on it.
  it('should_return_invalid_stars_without_a_throw_when_the_sort_stars_are_an_empty_list', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ stars: [] })]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_sort_threshold_has_an_extra_field', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ stars: [{ maxMoves: 30, extra: 1 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_sort_threshold_has_an_elapsed_limit', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ stars: [{ maxMoves: 30, maxElapsedMs: 1000 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_sort_threshold_moves_limit_is_negative', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ stars: [{ maxMoves: -1 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_second_sort_threshold_moves_limit_is_negative', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ stars: [{ maxMoves: 40 }, { maxMoves: -5 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_sort_threshold_moves_limit_is_a_decimal', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ stars: [{ maxMoves: 1.5 }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  it('should_return_invalid_stars_without_a_throw_when_a_sort_threshold_moves_limit_is_a_text', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ stars: [{ maxMoves: '30' }] }),
    ]);

    validators.thenTheAnswersAre(['invalid-stars']);
  });

  // A move limit of 0 is a valid limit: 0 is non-negative.
  it('should_build_the_level_when_the_max_moves_of_a_sort_threshold_is_zero', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.sortLevelWith({ stars: [{ maxMoves: 0 }] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  // No rule of the Sort section needs the topology (decision 6). The API
  // never rejects a level only because its topology is not hex.
  it('should_build_the_same_section_when_the_topology_of_the_sort_level_is_square', async () => {
    const section = LevelMother.sortSection();

    await validators.whenCheckingTheLevels([LevelMother.sortLevel(section, 'square')]);

    validators.thenTheDeliveredSectionsAre([section]);
  });

  it('should_build_the_same_section_when_the_topology_of_the_sort_level_is_cube', async () => {
    const section = LevelMother.sortSection();

    await validators.whenCheckingTheLevels([LevelMother.sortLevel(section, 'cube')]);

    validators.thenTheDeliveredSectionsAre([section]);
  });
});

describe('LevelValidators.check() and the topologies of the Fit section', () => {
  let validators: LevelValidatorsTestApi;

  beforeEach(() => {
    validators = new LevelValidatorsTestApi().givenTheFitAndTheSortLevelValidators();
  });

  // One hex step is a sixth of a turn: [q, r] turns to [-r, q + r].
  it('should_turn_1_0_to_0_1_when_a_hex_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [1, 0], rotation: 1, at: [0, 0], figure: [0, 1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_0_1_to_minus_1_1_when_a_hex_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [0, 1], rotation: 1, at: [0, 0], figure: [-1, 1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_2_minus_1_to_1_1_when_a_hex_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [2, -1], rotation: 1, at: [0, 0], figure: [1, 1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_0_0_to_0_0_when_a_hex_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [0, 0], rotation: 1, at: [0, 0], figure: [0, 0] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  // Six steps make a full turn, and a negative count turns the other way. A
  // count turns only the steps left after its whole turns, so the largest
  // safe integer runs no long loop.
  it('should_turn_no_step_when_a_hex_piece_turns_zero_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [1, 0], rotation: 0, at: [0, 0], figure: [1, 0] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_hex_piece_turns_two_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [1, 0], rotation: 2, at: [0, 0], figure: [-1, 1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_hex_piece_turns_six_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [1, 0], rotation: 6, at: [0, 0], figure: [1, 0] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_hex_piece_turns_seven_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [1, 0], rotation: 7, at: [0, 0], figure: [0, 1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_hex_piece_turns_one_step_the_other_way', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [1, 0], rotation: -1, at: [0, 0], figure: [1, -1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_hex_piece_turns_six_steps_the_other_way', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [1, 0], rotation: -6, at: [0, 0], figure: [1, 0] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_hex_piece_turns_the_largest_safe_integer_of_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', {
        cell: [1, 0],
        rotation: Number.MAX_SAFE_INTEGER,
        at: [0, 0],
        figure: [0, 1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  // One square step is a quarter turn: [col, row] turns to [-row, col], as
  // SquareCoord.turned() of the app does. Four steps make a full turn.
  it('should_turn_1_0_to_0_1_when_a_square_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { cell: [1, 0], rotation: 1, at: [0, 0], figure: [0, 1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_0_1_to_minus_1_0_when_a_square_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', {
        cell: [0, 1],
        rotation: 1,
        at: [0, 0],
        figure: [-1, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_2_3_to_minus_3_2_when_a_square_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', {
        cell: [2, 3],
        rotation: 1,
        at: [0, 0],
        figure: [-3, 2],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_0_0_to_0_0_when_a_square_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { cell: [0, 0], rotation: 1, at: [0, 0], figure: [0, 0] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_no_step_when_a_square_piece_turns_zero_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { cell: [1, 0], rotation: 0, at: [0, 0], figure: [1, 0] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_square_piece_turns_two_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', {
        cell: [1, 0],
        rotation: 2,
        at: [0, 0],
        figure: [-1, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_square_piece_turns_four_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { cell: [1, 0], rotation: 4, at: [0, 0], figure: [1, 0] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_square_piece_turns_five_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { cell: [1, 0], rotation: 5, at: [0, 0], figure: [0, 1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_square_piece_turns_one_step_the_other_way', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', {
        cell: [1, 0],
        rotation: -1,
        at: [0, 0],
        figure: [0, -1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_square_piece_turns_the_largest_safe_integer_of_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', {
        cell: [1, 0],
        rotation: Number.MAX_SAFE_INTEGER,
        at: [0, 0],
        figure: [0, -1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  // One triangle step is a sixth of a turn around the vertex at the origin,
  // as TriangleCoord.turned() of the app does. The six triangles around that
  // vertex follow each other, and each step flips the orientation: a cell
  // with an even col + row points up, and an odd one points down.
  it('should_turn_0_0_to_1_0_when_a_triangle_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: 1,
        at: [0, 0],
        figure: [1, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_1_0_to_2_0_when_a_triangle_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [1, 0],
        rotation: 1,
        at: [0, 0],
        figure: [2, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_2_0_to_2_1_when_a_triangle_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [2, 0],
        rotation: 1,
        at: [0, 0],
        figure: [2, 1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_2_1_to_1_1_when_a_triangle_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [2, 1],
        rotation: 1,
        at: [0, 0],
        figure: [1, 1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_1_1_to_0_1_when_a_triangle_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [1, 1],
        rotation: 1,
        at: [0, 0],
        figure: [0, 1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_0_1_to_0_0_when_a_triangle_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 1],
        rotation: 1,
        at: [0, 0],
        figure: [0, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_minus_1_1_to_minus_1_0_when_a_triangle_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [-1, 1],
        rotation: 1,
        at: [0, 0],
        figure: [-1, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_3_2_to_0_2_when_a_triangle_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [3, 2],
        rotation: 1,
        at: [0, 0],
        figure: [0, 2],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_minus_2_minus_3_to_5_minus_3_when_a_triangle_piece_turns_one_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [-2, -3],
        rotation: 1,
        at: [0, 0],
        figure: [5, -3],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_no_step_when_a_triangle_piece_turns_zero_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: 0,
        at: [0, 0],
        figure: [0, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_triangle_piece_turns_two_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: 2,
        at: [0, 0],
        figure: [2, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_triangle_piece_turns_six_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: 6,
        at: [0, 0],
        figure: [0, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_triangle_piece_turns_seven_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: 7,
        at: [0, 0],
        figure: [1, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_triangle_piece_turns_one_step_the_other_way', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: -1,
        at: [0, 0],
        figure: [0, 1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_turn_the_steps_left_after_whole_turns_when_a_triangle_piece_turns_the_largest_safe_integer_of_steps', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: Number.MAX_SAFE_INTEGER,
        at: [0, 0],
        figure: [1, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  // An offset of hex and square adds one value at a time, as the Fit example
  // of docs/level-format.md places piece b at [2, 0].
  it('should_add_the_offset_to_each_value_when_a_hex_piece_moves_by_2_0', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [0, 1], rotation: 0, at: [2, 0], figure: [2, 1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_add_the_offset_to_each_value_when_a_hex_piece_moves_by_minus_3_4', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('hex', { cell: [1, -2], rotation: 0, at: [-3, 4], figure: [-2, 2] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_add_the_offset_to_each_value_when_a_square_piece_moves_by_2_0', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', { cell: [0, 1], rotation: 0, at: [2, 0], figure: [2, 1] }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_add_the_offset_to_each_value_when_a_square_piece_moves_by_minus_3_4', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('square', {
        cell: [1, -2],
        rotation: 0,
        at: [-3, 4],
        figure: [-2, 2],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  // An offset of triangle counts lattice cells: one step of col is two
  // triangles to the right, and one step of row is one row down and one
  // triangle to the right. So a move never flips a triangle, as
  // TriangleCoord.translated() of the app does. A plain sum of the values
  // would take [0, 0] by [1, 0] to the down triangle [1, 0].
  it('should_keep_the_orientation_when_a_triangle_piece_moves_from_0_0_by_1_0', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: 0,
        at: [1, 0],
        figure: [2, 0],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_keep_the_orientation_when_a_triangle_piece_moves_from_0_0_by_0_1', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: 0,
        at: [0, 1],
        figure: [1, 1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_keep_the_orientation_when_a_triangle_piece_moves_from_1_0_by_minus_1_1', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [1, 0],
        rotation: 0,
        at: [-1, 1],
        figure: [0, 1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  it('should_keep_the_orientation_when_a_triangle_piece_moves_from_0_1_by_minus_1_1', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 1],
        rotation: 0,
        at: [-1, 1],
        figure: [-1, 2],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });

  // #229: the bundled fit-triangle-01 of the app turns a piece one step and
  // moves it one lattice step, so only a turn and a move of the triangle
  // topology cover its figure. The Object Mother builds that level here.
  it('should_build_the_level_when_a_triangle_piece_turns_one_step_and_moves_one_lattice_step', async () => {
    await validators.whenCheckingTheLevels([
      LevelMother.oneCellLevel('triangle', {
        cell: [0, 0],
        rotation: 1,
        at: [0, 1],
        figure: [2, 1],
      }),
    ]);

    validators.thenTheAnswersAre(['ok']);
  });
});

// The border reads a level that the service builds only through the delivery
// of the root, in the fields of the shared level format. Each part delivers
// its own value, and the section delivers its parts in order.
describe('LevelValidators.check() and the level that it builds', () => {
  let validators: LevelValidatorsTestApi;

  beforeEach(() => {
    validators = new LevelValidatorsTestApi().givenTheFitAndTheSortLevelValidators();
  });

  it('should_deliver_the_level_of_the_format_document_when_the_service_builds_the_fit_example', async () => {
    await validators.whenCheckingTheLevels([LevelMother.fitLevel()]);

    validators.thenTheDeliveredLevelsAre([levelExample('hexa-fit')]);
  });

  it('should_deliver_the_level_of_the_format_document_when_the_service_builds_the_sort_example', async () => {
    await validators.whenCheckingTheLevels([LevelMother.sortLevel()]);

    validators.thenTheDeliveredLevelsAre([levelExample('hexa-sort')]);
  });

  it('should_deliver_the_fixed_stacks_when_the_service_builds_the_sort_level_with_a_fixed_source', async () => {
    const fixed = { stacks: [['red', 'red', 'blue'], ['green'], ['blue', 'green']] };

    await validators.whenCheckingTheLevels([LevelMother.sortLevelWith({ source: fixed })]);

    validators.thenTheDeliveredLevelsAre([
      { ...levelExample('hexa-sort'), section: { ...LevelMother.sortSection(), source: fixed } },
    ]);
  });

  // A piece id and a color compare as written, as the app compares them.
  it('should_deliver_the_text_as_it_arrives_when_a_fit_piece_id_has_spaces', async () => {
    const { section, pieceA, pieceB, pieceC, placeA, placeB, placeC } = LevelMother.fitParts();
    const fit = {
      ...section,
      pieces: [{ ...pieceA, id: ' long piece ' }, pieceB, pieceC],
      witness: [{ ...placeA, piece: ' long piece ' }, placeB, placeC],
    };

    await validators.whenCheckingTheLevels([LevelMother.fitLevel(fit)]);

    validators.thenTheDeliveredLevelsAre([{ ...levelExample('hexa-fit'), section: fit }]);
  });

  it('should_deliver_the_text_as_it_arrives_when_a_sort_color_has_a_capital', async () => {
    const sort = { ...LevelMother.sortSection(), source: { seed: 7, colors: ['Red', 'red'] } };

    await validators.whenCheckingTheLevels([LevelMother.sortLevel(sort)]);

    validators.thenTheDeliveredLevelsAre([{ ...levelExample('hexa-sort'), section: sort }]);
  });

  // A negative zero is stored as 0, so two equal values deliver the same number.
  it('should_deliver_zero_when_a_fit_cell_is_a_negative_zero', async () => {
    const { section, figure } = LevelMother.fitParts();
    const fit = {
      ...section,
      figure: [[-0, 0], ...figure.slice(1)],
    };

    await validators.whenCheckingTheLevels([LevelMother.fitLevel(fit)]);

    validators.thenTheDeliveredLevelsAre([
      {
        ...levelExample('hexa-fit'),
        section: {
          ...fit,
          figure: [[0, 0], ...figure.slice(1)],
        },
      },
    ]);
  });

  it('should_deliver_zero_when_a_fit_rotation_is_a_negative_zero', async () => {
    const { section, placeA, placeB, placeC } = LevelMother.fitParts();
    const fit = {
      ...section,
      witness: [{ ...placeA, rotation: -0 }, placeB, placeC],
    };

    await validators.whenCheckingTheLevels([LevelMother.fitLevel(fit)]);

    validators.thenTheDeliveredLevelsAre([
      {
        ...levelExample('hexa-fit'),
        section: {
          ...fit,
          witness: [{ ...placeA, rotation: 0 }, placeB, placeC],
        },
      },
    ]);
  });

  it('should_deliver_zero_when_a_sort_seed_is_a_negative_zero', async () => {
    const sort = { ...LevelMother.sortSection(), source: { seed: -0, colors: ['red'] } };

    await validators.whenCheckingTheLevels([LevelMother.sortLevel(sort)]);

    validators.thenTheDeliveredLevelsAre([
      {
        ...levelExample('hexa-sort'),
        section: { ...sort, source: { seed: 0, colors: ['red'] } },
      },
    ]);
  });

  // The level keeps its own copy of each cell, so a change to the raw
  // section does not change it.
  it('should_keep_its_cells_when_the_raw_section_changes', async () => {
    const { section, figure } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([LevelMother.fitLevel(section)]);

    figure[0][0] = 9;

    validators.thenTheDeliveredLevelIs(levelExample('hexa-fit'));
  });

  // The level keeps its own copy of each cell, so a change to a delivered
  // list does not change the level that the service built.
  it('should_keep_its_cells_when_a_delivered_section_changes', async () => {
    const { section } = LevelMother.fitParts();

    await validators.whenCheckingTheLevels([LevelMother.fitLevel(section)]);

    validators.thenTheDeliveredLevelKeepsItsCells(levelExample('hexa-fit'));
  });
});
