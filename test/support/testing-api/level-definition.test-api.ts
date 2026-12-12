import { receiveJsonOf } from '../../../src/adapters/received.js';
import { type LevelDefinition, StoredLevel } from '../../../src/domain/level/level-definition.js';
import type { LevelProblem } from '../../../src/domain/level/level-problem.js';
import { GameId } from '../../../src/domain/shared/game-id.js';
import { LevelId } from '../../../src/domain/shared/level-id.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { Stars } from '../../../src/domain/shared/stars.js';
import { checkedLevel, type LevelJson } from '../level-format.js';
import { valueOf } from '../result.js';
import { WhenOutcome } from './when-outcome.js';

// The two answers of one comparison: the level asks the other level, and the
// other level asks the level.
interface Comparison {
  readonly forward: boolean;
  readonly backward: boolean;
}

type Decision = Result<LevelDefinition, LevelProblem>;

// Testing API of the aggregate root LevelDefinition (DS-6, S3-10, #503). The
// root has no collaborator, so it needs no test double. A case names a level
// as the JSON of docs/level-format.md. The given steps build it as the border
// does, through the LevelValidator of its game, so its section is a real Fit
// or Sort section. Each when step runs one operation of the root, and the
// then steps read its outcome. A then step fails when its when step did not
// run.
export class LevelDefinitionTestApi {
  private level: LevelDefinition | undefined;
  private stored: LevelDefinition | undefined;
  private readonly comparison = new WhenOutcome<Comparison>();
  private readonly identity = new WhenOutcome<boolean>();
  private readonly decision = new WhenOutcome<Decision>();
  private readonly mostStars = new WhenOutcome<Stars>();

  // The level that each when step asks. In the version rule it is the
  // incoming copy.
  givenALevel(json: LevelJson): this {
    this.level = checkedLevel(json);
    return this;
  }

  // The valid level that the store holds.
  givenTheStoredLevel(json: LevelJson): this {
    this.stored = checkedLevel(json);
    return this;
  }

  // Compares the level, in both directions, with another level.
  async whenComparingWithTheLevel(json: LevelJson): Promise<this> {
    const level = this.levelOf();
    const other = checkedLevel(json);
    await this.comparison.record(() =>
      Promise.resolve({ forward: level.equals(other), backward: other.equals(level) }),
    );
    return this;
  }

  // Asks the level if this gameId and this levelId are its identity.
  async whenAskedIfItIsIdentifiedBy(gameId: string, levelId: string): Promise<this> {
    const level = this.levelOf();
    const game = valueOf(GameId.of(gameId));
    const id = valueOf(LevelId.of(levelId));
    await this.identity.record(() => Promise.resolve(level.isIdentifiedBy(game, id)));
    return this;
  }

  // The incoming copy decides if it replaces the stored level.
  async whenDecidingToReplaceTheStoredLevel(): Promise<this> {
    const incoming = this.levelOf();
    const stored = StoredLevel.valid(this.storedOf());
    await this.decision.record(() => Promise.resolve(incoming.decideReplace(stored)));
    return this;
  }

  async whenAskedForTheMostStars(): Promise<this> {
    const level = this.levelOf();
    await this.mostStars.record(() => Promise.resolve(level.mostStars()));
    return this;
  }

  thenTheyAreTheSameLevel(): void {
    expect(this.comparison.value()).toEqual({ forward: true, backward: true });
  }

  thenTheyAreNotTheSameLevel(): void {
    expect(this.comparison.value()).toEqual({ forward: false, backward: false });
  }

  thenItConfirmsTheIdentity(): void {
    expect(this.identity.value()).toBe(true);
  }

  thenItDeniesTheIdentity(): void {
    expect(this.identity.value()).toBe(false);
  }

  // The decision gives the incoming copy: the border receives this level from
  // it.
  thenTheDecisionGivesTheLevel(json: LevelJson): void {
    expect(receiveJsonOf(valueOf(this.decision.value()))).toEqual(json);
  }

  thenTheDecisionFailsWith(problem: LevelProblem): void {
    expect(this.decision.value()).toEqual({ ok: false, error: problem });
  }

  // The decision throws this error: a defect of the caller, not a level
  // problem.
  thenTheDecisionThrows(error: Error): void {
    const rejection = this.decision.rejection();
    expect(() => {
      throw rejection;
    }).toThrow(error);
  }

  thenTheMostStarsAre(stars: number): void {
    expect(this.mostStars.value().equals(valueOf(Stars.of(stars)))).toBe(true);
  }

  private levelOf(): LevelDefinition {
    if (this.level === undefined) {
      throw new Error('Give the level before the when step.');
    }
    return this.level;
  }

  private storedOf(): LevelDefinition {
    if (this.stored === undefined) {
      throw new Error('Give the stored level before the when step.');
    }
    return this.stored;
  }
}
