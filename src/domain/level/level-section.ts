import { valueOrThrow } from '../shared/result.js';
import { Stars } from '../shared/stars.js';

// The part that every section of a level holds, whatever its game: the star
// thresholds (DS-6). The stars are cumulative, so a play gets one star for
// each leading threshold that it meets, and the most stars of a play is the
// count of thresholds (decided on #134, built on #135). FitSection and
// SortSection implement it.
export interface LevelSection {
  mostStars(): Stars;

  // Two sections are equal when they hold equal fields in the same order.
  // The version rule of S3-10 calls it on two copies of one level, so the
  // caller gives a section of the same game: same key, same game, same
  // section type. A section of another type is a defect of the caller, as
  // for the version rule of LevelDefinition.accepts().
  equals(other: LevelSection): boolean;
}

// The most stars of a list of star thresholds: its count. A count is a
// non-negative safe integer, so a failed Result is a defect of the code.
export function mostStarsOf(thresholds: readonly unknown[]): Stars {
  return valueOrThrow(
    Stars.of(thresholds.length),
    (problem) => new RangeError(`The count of star thresholds breaks the rule ${problem}.`),
  );
}
