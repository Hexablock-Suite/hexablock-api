import type { ValueReceiver } from '../shared/value-receiver.js';

// The code of the rule that a level breaks (decision 11). For a level
// problem, the code is the message: the border writes the name of the level
// and the code. The code carries no text that a client sent.
// A client sees 18 codes through PUT /v1/levels (#223). CLIENT_CODES holds
// them in the order of the 400 answer, and docs/level-format.md lists them.
// - invalid-order, invalid-version, invalid-topology: a value of the common part.
// - game-without-levels: no LevelValidator serves the gameId, as for Lines and Merge.
// - unknown-topology: the code knows no Topology for the topology of a Fit level (decision 6).
// - invalid-section: the section is not an object with exactly its fields.
// - invalid-figure, invalid-pieces, invalid-witness, invalid-stars: a field of the Fit section.
// - invalid-radius, invalid-goals, invalid-source, invalid-stars: a field of the Sort section.
// - unequal-area, inexact-witness: the Fit section fails A5. The pieces do not have the area
//   of the figure, or the witness does not place each piece once and cover the figure exactly.
// - older-version: the incoming copy of a level has a lower version than the stored copy (S3-10).
// - changed-content: the incoming copy keeps the version of the stored copy, but its other
//   content differs, so it would overwrite the stored content without raising the version (S3-10).
// - repeated-level: the batch of the update holds two entries of the same level (API-FR-04).
// The other eight codes are part codes: invalid-coordinate, invalid-rotation,
// invalid-piece, invalid-piece-id, invalid-placement, invalid-star-threshold,
// invalid-seed and invalid-color. A value object keeps the code of its own
// rule. The section that reads the part gives the code of its field, so no
// client sees a part code.
const CLIENT_CODES = [
  'invalid-order',
  'invalid-version',
  'invalid-topology',
  'game-without-levels',
  'unknown-topology',
  'invalid-section',
  'invalid-figure',
  'invalid-pieces',
  'invalid-witness',
  'invalid-stars',
  'unequal-area',
  'inexact-witness',
  'invalid-radius',
  'invalid-goals',
  'invalid-source',
  'older-version',
  'changed-content',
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
