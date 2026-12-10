// The code of the rule that a level breaks (decision 11). For a level
// problem, the code is the message: the border writes the name of the level
// and the code. The code carries no text of the incoming level.
// A whole level gives the code of its own rule or of one of its fields. Each
// such code below names its rule. The part codes at the end belong to a value
// object inside a field: the value object keeps the code of its own rule, and
// the section that reads the part gives the code of its field, so the problem
// of a whole level is never a part code.
export type LevelProblem =
  // A value of the common part.
  | 'invalid-order'
  | 'invalid-version'
  | 'invalid-topology'
  // No LevelValidator serves the gameId, as for Lines and Merge.
  | 'game-without-levels'
  // The code knows no Topology for the topology of a Fit level (decision 6).
  | 'unknown-topology'
  // The section is not an object with exactly its fields.
  | 'invalid-section'
  // A field of the Fit section.
  | 'invalid-figure'
  | 'invalid-pieces'
  | 'invalid-witness'
  // A field of the Fit section or of the Sort section: the star thresholds.
  | 'invalid-stars'
  // The Fit section fails A5: the pieces do not have the area of the figure.
  | 'unequal-area'
  // The Fit section fails A5: the witness does not place each piece once and
  // cover the figure exactly.
  | 'inexact-witness'
  // A field of the Sort section.
  | 'invalid-radius'
  | 'invalid-goals'
  | 'invalid-source'
  // The incoming copy of a level has a lower version than the stored copy
  // (S3-10).
  | 'older-version'
  // The incoming copy keeps the version of the stored copy, but its other
  // content differs, so it would overwrite the stored content without raising
  // the version (S3-10).
  | 'changed-content'
  // The batch of the update holds two entries of the same level (API-FR-04).
  | 'repeated-level'
  // The part codes.
  | 'invalid-coordinate'
  | 'invalid-rotation'
  | 'invalid-piece'
  | 'invalid-piece-id'
  | 'invalid-placement'
  | 'invalid-star-threshold'
  | 'invalid-seed'
  | 'invalid-color';
