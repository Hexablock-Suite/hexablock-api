import { valueOrThrow } from '../shared/result.js';
import type { LevelProblem } from './level-problem.js';
import { Coordinate } from './coordinate.js';
import { Rotation } from './rotation.js';
import type { Topology } from './topology.js';

// The defect of a constant of this file. The constants are fixed, so a failed
// Result is a defect of the code.
const defectOf = (problem: LevelProblem): RangeError =>
  new RangeError(`A constant of the square topology breaks the rule ${problem}.`);

// A square cell has two values, as the origin does.
const ORIGIN = valueOrThrow(Coordinate.of([0, 0]), defectOf);

// One step is a quarter turn around the origin. It takes the unit cell
// [1, 0] to [0, 1] and the unit cell [0, 1] to [-1, 0].
const ONE_STEP = [
  valueOrThrow(Coordinate.of([0, 1]), defectOf),
  valueOrThrow(Coordinate.of([-1, 0]), defectOf),
];

// Four steps make a full turn.
const FULL_TURN = valueOrThrow(Rotation.of(4), defectOf);

// The square topology of docs/level-format.md, with the rules of
// SquareTopology in the app. A cell is [col, row]. One rotation step turns
// [col, row] to [-row, col], so four steps of 90° make a full turn (A5). A
// move adds the offset one value at a time.
export class SquareTopology implements Topology {
  holds(cell: Coordinate): boolean {
    return cell.hasSameLengthAs(ORIGIN);
  }

  turn(cell: Coordinate, rotation: Rotation): Coordinate {
    return rotation.turn(cell, (turned) => turned.turnedBy(ONE_STEP), FULL_TURN);
  }

  move(cell: Coordinate, at: Coordinate): Coordinate {
    return cell.movedBy(at);
  }
}
