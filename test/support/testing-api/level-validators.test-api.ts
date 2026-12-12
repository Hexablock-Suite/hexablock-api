import { receiveJsonOf, receiveValueOf, type Json } from '../../../src/adapters/received.js';
import type { IncomingLevel } from '../../../src/application/levels/update-levels.use-case.js';
import { FitLevelValidator } from '../../../src/domain/level/fit/fit-level-validator.js';
import type { FitSection } from '../../../src/domain/level/fit/fit-section.js';
import { HexTopology } from '../../../src/domain/level/hex-topology.js';
import type { LevelDefinition } from '../../../src/domain/level/level-definition.js';
import { LevelOrder } from '../../../src/domain/level/level-order.js';
import type { LevelProblem } from '../../../src/domain/level/level-problem.js';
import {
  type LevelValidatorEntry,
  LevelValidators,
} from '../../../src/domain/level/level-validators.js';
import { LevelVersion } from '../../../src/domain/level/level-version.js';
import { SortLevelValidator } from '../../../src/domain/level/sort/sort-level-validator.js';
import { SquareTopology } from '../../../src/domain/level/square-topology.js';
import { Topologies } from '../../../src/domain/level/topologies.js';
import { TopologyId } from '../../../src/domain/level/topology-id.js';
import { TriangleTopology } from '../../../src/domain/level/triangle-topology.js';
import { GameId } from '../../../src/domain/shared/game-id.js';
import { LevelId } from '../../../src/domain/shared/level-id.js';
import type { Result } from '../../../src/domain/shared/result.js';
import { levelExample, valueOf } from '../level-format.js';
import { WhenOutcome } from './when-outcome.js';

const LEVEL_01 = valueOf(LevelId.of('level-01'));
const FIRST = valueOf(LevelOrder.of(1));
const V1 = valueOf(LevelVersion.of(1));
const HEX = valueOf(TopologyId.of('hex'));

// The topologies that the composition root registers: hex, square and
// triangle.
const TOPOLOGIES = Topologies.of([
  [valueOf(TopologyId.of('hex')), new HexTopology()],
  [valueOf(TopologyId.of('square')), new SquareTopology()],
  [valueOf(TopologyId.of('triangle')), new TriangleTopology()],
]);

type Checked = Result<LevelDefinition, LevelProblem>;

// Testing API of the domain service LevelValidators (decision 5). The given
// steps register a real LevelValidator per game, as the composition root does, and
// a test names no test double: they are the real Fit and Sort
// LevelValidators. The when steps build the registry and check one level or a
// batch of the Object Mother, and the then steps check the answer or the
// level that the service built. The service is synchronous, but its when
// steps are async and return the Testing API, as the when steps of the use
// cases do (#254). A level of whenCheckingALevelOf is level-01, order 1,
// version 1, on the hex topology, with the raw section of the call. A then
// step fails when no when step ran.
export class LevelValidatorsTestApi {
  private readonly entries: LevelValidatorEntry[] = [];
  private fitLevel: Checked | undefined;
  private readonly built = new WhenOutcome<LevelValidators>();
  private readonly checked = new WhenOutcome<Checked>();
  private readonly batch = new WhenOutcome<readonly Checked[]>();

  // The real Fit LevelValidator over the three topologies, for the game of the call.
  givenAFitLevelValidatorFor(gameId: string): this {
    this.entries.push([valueOf(GameId.of(gameId)), new FitLevelValidator(TOPOLOGIES)]);
    return this;
  }

  // The real Sort LevelValidator, for the game of the call.
  givenASortLevelValidatorFor(gameId: string): this {
    this.entries.push([valueOf(GameId.of(gameId)), new SortLevelValidator()]);
    return this;
  }

  // The LevelValidators as the composition root registers them: Fit for hexa-fit,
  // and Sort for hexa-sort.
  givenTheFitAndTheSortLevelValidators(): this {
    return this.givenAFitLevelValidatorFor('hexa-fit').givenASortLevelValidatorFor('hexa-sort');
  }

  // The service built this Fit level before the when step.
  givenTheFitLevelBuiltFrom(level: IncomingLevel): this {
    this.fitLevel = this.checkedBy(LevelValidators.of(this.entries), level);
    return this;
  }

  async whenBuildingTheRegistry(): Promise<this> {
    await this.built.record(() => Promise.resolve(LevelValidators.of(this.entries)));
    return this;
  }

  // Checks level-01 of the game with the raw section of the call. The when
  // step builds the GameId again, so the registry finds the LevelValidator by value.
  async whenCheckingALevelOf(gameId: string, section: Record<string, unknown>): Promise<this> {
    await this.checked.record(() =>
      Promise.resolve(
        LevelValidators.of(this.entries).check(
          valueOf(GameId.of(gameId)),
          LEVEL_01,
          FIRST,
          V1,
          HEX,
          section,
        ),
      ),
    );
    return this;
  }

  // Checks the complete example of the game in the format document, as the
  // border hands it over: the common part as domain values and the section
  // as it arrives.
  async whenCheckingTheExampleOf(gameId: 'hexa-fit' | 'hexa-sort'): Promise<this> {
    const json = levelExample(gameId);
    await this.checked.record(() =>
      Promise.resolve(
        LevelValidators.of(this.entries).check(
          valueOf(GameId.of(json.gameId)),
          valueOf(LevelId.of(json.levelId)),
          valueOf(LevelOrder.of(json.order)),
          valueOf(LevelVersion.of(json.version)),
          valueOf(TopologyId.of(json.topology)),
          json.section,
        ),
      ),
    );
    return this;
  }

  // Checks each incoming level of the Object Mother, in the order of the
  // call. The service is synchronous, so one when step answers for all of
  // them.
  async whenCheckingTheLevels(levels: readonly IncomingLevel[]): Promise<this> {
    await this.batch.record(() => {
      const registry = LevelValidators.of(this.entries);
      return Promise.resolve(levels.map((level) => this.checkedBy(registry, level)));
    });
    return this;
  }

  // The border changes the figure that the Fit level delivered: it writes
  // into the values of the first cell, and then it empties the list. A then
  // step reads a new delivery of the level. The step changes the lists that
  // the domain gave, because receiveJsonOf() gives a copy of each list.
  async whenTheBorderChangesTheFigureItReceived(): Promise<this> {
    const fitLevel = this.fitLevel;
    if (fitLevel === undefined) {
      throw new Error('Give the Fit level before this when step.');
    }
    await this.batch.record(() => {
      const { section } = receiveValueOf(this.levelOf(fitLevel));
      const { figure } = receiveValueOf(section as FitSection);
      (receiveValueOf(figure[0]) as number[])[1] = 9;
      (figure as unknown[]).splice(0);
      return Promise.resolve([fitLevel]);
    });
    return this;
  }

  thenTheCheckSucceeds(): void {
    expect(this.checked.value().ok).toBe(true);
  }

  thenTheCheckFailsWith(problem: LevelProblem): void {
    expect(this.checked.value()).toEqual({ ok: false, error: problem });
  }

  thenTheRegistryIsRefusedWith(error: Error): void {
    const rejection = this.built.rejection();
    expect(() => {
      throw rejection;
    }).toThrow(error);
  }

  // The answer of the service for each level of the batch: ok, or the code
  // of its problem.
  thenTheAnswersAre(answers: readonly string[]): void {
    expect(this.batch.value().map((answer) => (answer.ok ? 'ok' : answer.error))).toEqual(answers);
  }

  // The levels that the service built, as the border receives them.
  thenTheDeliveredLevelsAre(jsons: readonly unknown[]): void {
    expect(this.deliveredLevels()).toEqual(jsons);
  }

  thenTheDeliveredLevelIs(json: unknown): void {
    expect(this.deliveredLevels()).toEqual([json]);
  }

  // The section of each level that the service built, as the border
  // receives it.
  thenTheDeliveredSectionsAre(sections: readonly unknown[]): void {
    expect(this.deliveredLevels().map((json) => (json as { section: Json }).section)).toEqual(
      sections,
    );
  }

  private checkedBy(registry: LevelValidators, level: IncomingLevel): Checked {
    return registry.check(
      level.gameId,
      level.levelId,
      level.order,
      level.version,
      level.topology,
      level.section,
    );
  }

  // The level that the service built for one answer of the batch. A failed
  // answer builds no level, so a then step that delivers levels fails on it.
  private levelOf(answer: Checked): LevelDefinition {
    if (!answer.ok) {
      throw new Error('The service built no level for the level that fails.');
    }
    return answer.value;
  }

  private deliveredLevels(): Json[] {
    return this.batch.value().map((answer) => receiveJsonOf(this.levelOf(answer)));
  }
}
