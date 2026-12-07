import type { PlayerProgressReceiver } from '../../domain/progress/player-progress.js';

// What the border gets of a progress: both progress use cases return it. It
// has one operation, deliverTo(), and no field, so the border receives the
// parts of the progress and cannot call recordScore() or recordLevel() through
// the type. PlayerProgress fits it, so the use cases pass the progress on and
// build nothing. The key arrives inside the delivery: the answer of one user
// names its game, and the mapper of the border leaves the userId out of the
// body (#299, #396). This is a rule of the declared type: the value at run
// time is the progress itself, and a dependency rule keeps src/adapters/http
// from importing the class (decision 12).
export interface ProgressView {
  deliverTo(receiver: PlayerProgressReceiver): void;
}
