import type { ValueReceiver } from '../shared/value-receiver.js';

// The code of the rule that a level breaks (decision 11). For a level
// problem, the code is the message: the border writes the name of the level
// and the code. The code carries no text that a client sent.
// A client sees the codes of CLIENT_CODES through PUT /v1/levels (#223), in
// the order of the 400 answer. Each entry names its rule. The other codes of
// LevelProblem are part codes: a value object keeps the code of its own rule,
// and the section that reads the part gives the code of its field, so no
// client sees a part code.
const CLIENT_CODES = [
  // A value of the common part.
  'invalid-order',
  'invalid-version',
  'invalid-topology',
  // No LevelValidator serves the gameId, as for Lines and Merge.
  'game-without-levels',
  // The code knows no Topology for the topology of a Fit level (decision 6).
  'unknown-topology',
  // The section is not an object with exactly its fields.
  'invalid-section',
  // A field of the Fit section.
  'invalid-figure',
  'invalid-pieces',
  'invalid-witness',
  // A field of the Fit section or of the Sort section: the star thresholds.
  'invalid-stars',
  // The Fit section fails A5: the pieces do not have the area of the figure.
  'unequal-area',
  // The Fit section fails A5: the witness does not place each piece once and
  // cover the figure exactly.
  'inexact-witness',
  // A field of the Sort section.
  'invalid-radius',
  'invalid-goals',
  'invalid-source',
  // The incoming copy of a level has a lower version than the stored copy
  // (S3-10).
  'older-version',
  // The incoming copy keeps the version of the stored copy, but its other
  // content differs, so it would overwrite the stored content without raising
  // the version (S3-10).
  'changed-content',
  // The batch of the update holds two entries of the same level (API-FR-04).
  'repeated-level',
] as const;

// The client codes as one union. The alias stays local to the module, so the
// number that reads the list is not part of an exported signature.
type ClientCode = (typeof CLIENT_CODES)[number];

export type LevelProblem =
  | ClientCode
  | 'invalid-coordinate'
  | 'invalid-rotation'
  | 'invalid-piece'
  | 'invalid-piece-id'
  | 'invalid-placement'
  | 'invalid-star-threshold'
  | 'invalid-seed'
  | 'invalid-color';

// The client codes of a level problem. The object delivers the codes in the
// order of the 400 answer of PUT /v1/levels, and no operation returns them.
// The border builds the code fragment of the 400 description from it, as it
// builds the pattern of a username from USERNAME_CHARACTERS (#149).
export class ClientLevelProblemCodes {
  deliverTo(receiver: ValueReceiver<readonly ClientCode[]>): void {
    receiver.receive(CLIENT_CODES);
  }
}

export const CLIENT_LEVEL_PROBLEM_CODES = new ClientLevelProblemCodes();
