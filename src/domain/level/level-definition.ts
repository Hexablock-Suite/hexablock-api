import type { GameId } from '../shared/game-id.js';
import type { LevelId } from '../shared/level-id.js';
import type { Stars } from '../shared/stars.js';
import { err, ok, type Result } from '../shared/result.js';
import type { ValueReceiver } from '../shared/value-receiver.js';
import type { LevelOrder } from './level-order.js';
import type { LevelProblem } from './level-problem.js';
import type { LevelSection } from './level-section.js';
import type { LevelVersion } from './level-version.js';
import type { StoredLevelProblem } from './stored-level.js';
import type { TopologyId } from './topology-id.js';

// The stored state of one gameId and levelId, as LevelUpdater.update() gives
// it to its change. Two updates of one level run one after the other, so
// each change reads what the previous one saved (#147). It lives in this
// file because the valid state holds a level and replaceWith() asks it, so
// two files would import each other (#221). The three states are closed, so
// the one operation handles each:
// - absent: no level is stored for the key.
// - valid: a stored level that the LevelValidator of its gameId restores. The
//   version rule asks the stored copy.
// - broken: a stored level that breaks a rule. It has no level. It holds the
//   code of its first broken rule and its stored version, or null when the
//   stored version itself breaks the rule of LevelVersion. So a broken level
//   never passes as an absent level.
// The concrete states are classes of this file, and no other file builds
// them: the border builds each state through the factories, and the version
// rule runs through the one operation replaceWith() (#293). Their
// constructors stay reachable in this file alone, because the classes are
// not exported.
export abstract class StoredLevel {
  protected constructor() {}

  // No level is stored for the key.
  static absent(): StoredLevel {
    return new AbsentStoredLevel();
  }

  // A stored level that the LevelValidator of its gameId restores. The border
  // builds the level, as it builds every domain value.
  static valid(level: LevelDefinition): StoredLevel {
    return new ValidStoredLevel(level);
  }

  // A stored level that breaks a rule. It gives the code of its first broken
  // rule and its stored version, or null when the stored version itself
  // breaks the rule of LevelVersion.
  static broken(reason: StoredLevelProblem, version: LevelVersion | null): StoredLevel {
    return new BrokenStoredLevel(reason, version);
  }

  // The version rule of S3-10 over this stored state. The incoming copy
  // replaces an absent level, asks the version rule of a valid stored copy,
  // and compares with the stored version of a broken level, when it holds a
  // valid one, because it has no content to repeat.
  abstract replaceWith(incoming: LevelDefinition): Result<LevelDefinition, LevelProblem>;
}

// No level is stored for the key: an update takes the incoming copy.
class AbsentStoredLevel extends StoredLevel {
  replaceWith(incoming: LevelDefinition): Result<LevelDefinition, LevelProblem> {
    return ok(incoming);
  }
}

// A stored level that the LevelValidator of its gameId restores: the version rule
// asks the stored copy.
class ValidStoredLevel extends StoredLevel {
  constructor(private readonly level: LevelDefinition) {
    super();
  }

  replaceWith(incoming: LevelDefinition): Result<LevelDefinition, LevelProblem> {
    return this.level.accepts(incoming);
  }
}

// A stored level that breaks a rule. It has no content to repeat, so the
// version rule compares with the stored version alone, when it holds a valid
// one (#147).
class BrokenStoredLevel extends StoredLevel {
  constructor(
    private readonly reason: StoredLevelProblem,
    private readonly version: LevelVersion | null,
  ) {
    super();
  }

  replaceWith(incoming: LevelDefinition): Result<LevelDefinition, LevelProblem> {
    return this.version !== null && incoming.isOlderThan(this.version)
      ? err('older-version')
      : ok(incoming);
  }
}

// Entity and aggregate root of one level definition (DS-6, API-FR-04, decision
// 4). Its identity is the gameId plus the levelId. It holds the common part
// and the section of its game: TSection is FitSection or SortSection.
// The class bounds TSection by LevelSection, because the level asks its
// section mostStars(). LevelSection is the default, so a level of any game
// is a LevelDefinition (decision 4, #222).
// A level is born valid. of() builds a level only from a section that its
// section type accepted, so no level with an unchecked section exists.
// The boundary is one level. The section rules hold inside one level, and so
// does the version rule of S3-10, which compares two copies of the same
// level. No requirement links two different levels (DS-6, DS-11, S3-02,
// S3-10): two entries of the same key in one update batch are two copies of
// that one level, and the use case that updates the levels checks them
// together before it saves.
// The level has no getter. deliverTo() gives its parts to a receiver of the
// border, in the fields of the shared level format (docs/level-format.md).
export class LevelDefinition<TSection extends LevelSection = LevelSection> {
  private constructor(
    private readonly gameId: GameId,
    private readonly levelId: LevelId,
    private readonly order: LevelOrder,
    private readonly version: LevelVersion,
    private readonly topology: TopologyId,
    private readonly section: TSection,
  ) {}

  // Takes the Result of the section factory. A failed section gives its level
  // problem, and no level exists. The values of the common part check their
  // own rules when the border builds them.
  static of<TSection extends LevelSection>(
    gameId: GameId,
    levelId: LevelId,
    order: LevelOrder,
    version: LevelVersion,
    topology: TopologyId,
    section: Result<TSection, LevelProblem>,
  ): Result<LevelDefinition<TSection>, LevelProblem> {
    return section.ok
      ? ok(new LevelDefinition(gameId, levelId, order, version, topology, section.value))
      : section;
  }

  // Two levels are the same level when they have the same gameId and the
  // same levelId. The other data does not count: two copies of one level can
  // have two versions (DS-11).
  equals(other: LevelDefinition): boolean {
    return this.isIdentifiedBy(other.gameId, other.levelId);
  }

  // Tells if this level has this gameId and this levelId. LevelRepository
  // saves a level only under the key of its update. A LevelResult pairs
  // with its level through it too, as a PlayedLevel of the progress (#290).
  isIdentifiedBy(gameId: GameId, levelId: LevelId): boolean {
    return this.gameId.equals(gameId) && this.levelId.equals(levelId);
  }

  // The version rule of S3-10. This level is the stored copy. It accepts an
  // incoming copy with a higher version whatever its content, and an
  // incoming copy with an equal version only when it repeats the stored
  // content: the order, the topology and the section. It rejects a lower
  // version with older-version, and an equal version with other content
  // with changed-content, because that copy would overwrite the stored
  // content without raising the version, and the players would never get it.
  // A retry of the same update is safe: its copies repeat the stored
  // content. The rule compares two copies of one level, so another level is
  // a defect of the caller and throws.
  accepts(incoming: LevelDefinition<TSection>): Result<LevelDefinition<TSection>, LevelProblem> {
    if (!this.equals(incoming)) {
      throw new RangeError('The version rule compares two copies of one level.');
    }
    if (incoming.isOlderThan(this.version)) {
      return err('older-version');
    }
    return incoming.version.equals(this.version) && !this.hasTheContentOf(incoming)
      ? err('changed-content')
      : ok(incoming);
  }

  // Tells if the other copy of this level repeats the content of this copy:
  // the order, the topology and the section. The versions may differ: a
  // version marks the copy, not the content. The gameId and the levelId are
  // equal when this comparison runs, because only the version rule of two
  // copies of one level calls it.
  private hasTheContentOf(other: LevelDefinition<TSection>): boolean {
    return (
      this.order.equals(other.order) &&
      this.topology.equals(other.topology) &&
      this.section.equals(other.section)
    );
  }

  // The version rule of S3-10 over the stored state of the level (#174).
  // This level is the incoming copy, and the stored state decides through
  // its one operation replaceWith(): an absent level takes it, a valid
  // stored level asks the version rule of its copy, which also compares the
  // content of two copies with an equal version, and a broken stored level
  // compares only its version, when it holds a valid one, because it has no
  // content to repeat. The use case only coordinates.
  decideReplace(stored: StoredLevel): Result<LevelDefinition, LevelProblem> {
    return stored.replaceWith(this);
  }

  // Tells if this copy is older than a stored version (S3-10). A stored level
  // that breaks a rule gives only its version, so the version rule over that
  // level compares with the version alone (#147). An equal version is not older.
  isOlderThan(version: LevelVersion): boolean {
    return this.version.isOlderThan(version);
  }

  // The most stars that a play of this level can carry: the count of the
  // star thresholds of its section (DS-6, decided on #134, built on #135).
  // A LevelResult asks it through PlayedLevel, so the progress holds the
  // rule of the stars of a play, and the level gives only its limit (#290).
  mostStars(): Stars {
    return this.section.mostStars();
  }

  // Delivers the common part and the section to a receiver of the border, in
  // the fields of the shared level format. No operation returns them. Each
  // part delivers its own value in turn, and the section delivers its parts.
  deliverTo(
    receiver: ValueReceiver<{
      readonly gameId: GameId;
      readonly levelId: LevelId;
      readonly order: LevelOrder;
      readonly version: LevelVersion;
      readonly topology: TopologyId;
      readonly section: TSection;
    }>,
  ): void {
    receiver.receive({
      gameId: this.gameId,
      levelId: this.levelId,
      order: this.order,
      version: this.version,
      topology: this.topology,
      section: this.section,
    });
  }
}
