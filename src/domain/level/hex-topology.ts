import { valueOrThrow } from '../shared/result.js';
import type { LevelProblem } from './level-problem.js';
import { Coordinate } from './coordinate.js';
import { Rotation } from './rotation.js';
import type { Topology } from './topology.js';

// The defect of a constant of this file. The constants are fixed, so a failed
// Result is a defect of the code.
const defectOf = (problem: LevelProblem): RangeError =>
  new RangeError(`A constant of the hex topology breaks the rule ${problem}.`);

// A hex cell has two values, as the origin does.
const ORIGIN = valueOrThrow(Coordinate.of([0, 0]), defectOf);

// One step is a sixth of a turn around the origin. It takes the unit cell
// [1, 0] to [0, 1] and the unit cell [0, 1] to [-1, 1].
const ONE_STEP = [
  valueOrThrow(Coordinate.of([0, 1]), defectOf),
  valueOrThrow(Coordinate.of([-1, 1]), defectOf),
];

// Six steps make a full turn.
const FULL_TURN = valueOrThrow(Rotation.of(6), defectOf);

// The hex topology of docs/level-format.md. A cell is [q, r] in axial
// coordinates. One rotation step turns [q, r] to [-r, q + r], so six steps
// of 60° make a full turn (A5). A move adds the offset one value at a time.
export class HexTopology implements Topology {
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
