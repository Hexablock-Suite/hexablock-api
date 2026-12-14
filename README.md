<!-- The banner comes from brand/tools/profile-assets/gen.py --repo hexablock-api in Hexablock-Suite/.github. Regenerate it there; do not edit the SVG files by hand. -->
<img src="docs/assets/banner-light.svg" alt="HexaBlock API. REST backend: users, progress, leaderboards and level definitions, with Drizzle and OpenAPI docs." width="100%">

# HexaBlock API

The REST backend of the four HexaBlock puzzle games: accounts, progress, leaderboards and level definitions.

[Download the APK (v1.0.0)](https://github.com/Hexablock-Suite/hexablock-app/releases/tag/v1.0.0) · [API docs in Swagger](https://hexablock-api-qb26.onrender.com/docs) · [Documentation site](https://hexablock-suite.github.io/.github/docs/) · [Class diagram explorer](https://hexablock-suite.github.io/.github/diagram/) · [hexablock-app](https://github.com/Hexablock-Suite/hexablock-app)

## Project Title & Badges

[![hexablock-api CI](https://github.com/Hexablock-Suite/hexablock-api/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Hexablock-Suite/hexablock-api/actions/workflows/ci.yml)
[![Types of tests: unit, integration, end to end, contract](https://img.shields.io/badge/tests-unit%20%7C%20integration%20%7C%20e2e%20%7C%20contract-2ea44f?style=flat-square&labelColor=262830)](#running-tests)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square&labelColor=262830)](LICENSE)

## Description

HexaBlock API keeps what players share across devices and with other players. The client, [hexablock-app](https://github.com/Hexablock-Suite/hexablock-app), runs the four games (Hexa Lines, Hexa Fit, Hexa Sort and Hexa Merge) and works offline. The API also stores the levels of Fit and Sort, so new levels reach players without an app update.

The API is TypeScript on Node 26, with NestJS for HTTP, Drizzle ORM on PostgreSQL, and Vitest and Pact for the tests. Render hosts the API with a Neon database ([docs/DEPLOY.md](docs/DEPLOY.md)). The requirements are in [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md).

### Find your way

| Question                                     | Answer                                                                         |
| -------------------------------------------- | ------------------------------------------------------------------------------ |
| Which endpoints does the API have?           | [Endpoints](#endpoints)                                                        |
| How does a request cross the layers?         | [One request through the layers](#one-request-through-the-layers)              |
| How do the levels of a new game enter?       | [A variant with level files](docs/EXTENSIBILITY.md#a-variant-with-level-files) |
| Which patterns does the code use, and where? | [Design Patterns](#design-patterns)                                            |
| How do the aspects work?                     | [AOP](#aop)                                                                    |
| How do I run the API?                        | [Getting Started](#getting-started)                                            |
| How is it tested?                            | [Running Tests](#running-tests)                                                |
| How did the team use AI?                     | [AI_USAGE.md](AI_USAGE.md)                                                     |

### Endpoints

The API has ten endpoints, and six of them need a token from the sign-in.

| Method | Path                                        | What it does                                            | Token               |
| ------ | ------------------------------------------- | ------------------------------------------------------- | ------------------- |
| GET    | `/v1/health`                                | Answers that the service is up.                         | No                  |
| POST   | `/v1/auth/register`                         | Creates an account.                                     | No                  |
| POST   | `/v1/auth/login`                            | Signs in and gives the access token.                    | No                  |
| GET    | `/v1/auth/me`                               | Gives the user of the token.                            | Yes                 |
| POST   | `/v1/progress`                              | Syncs the high score and the level results of one game. | Yes                 |
| GET    | `/v1/progress/{gameId}`                     | Gives the progress of the player in one game.           | Yes                 |
| GET    | `/v1/leaderboard/{gameId}`                  | Gives the global leaderboard of one game.               | Yes                 |
| GET    | `/v1/leaderboard/{gameId}/levels/{levelId}` | Gives the leaderboard of one level.                     | Yes                 |
| GET    | `/v1/levels`                                | Gives the level definitions of Fit and Sort.            | No                  |
| PUT    | `/v1/levels`                                | Adds or updates level definitions.                      | Yes, a level editor |

Every HTTP error has the same body, [`ErrorDto`](src/adapters/http/error.dto.ts). The full contract is in [Swagger](https://hexablock-api-qb26.onrender.com/docs) and in [openapi/openapi.json](openapi/openapi.json). The published API sleeps after some idle time, and its first answer can take up to a minute.

## Architecture

The API follows Clean Architecture with four layers. Every source dependency points toward the domain.

<img src="docs/architecture/layers/views/layers-1-rings.png" width="830" alt="The four Clean layers as concentric rings, with each port on the edge of the use cases, the adapter that implements it, and the logos of NestJS, JWT, Swagger, Node.js, Drizzle and PostgreSQL outside.">

| Layer                     | Folder                                     | What lives there                                                                                                               | May import                                         |
| ------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| 1. Entities               | [`src/domain`](src/domain)                 | Aggregates, value objects and domain services, such as [`PlayerProgress`](src/domain/progress/player-progress.ts).             | Layer 1, and no package                            |
| 2. Use cases              | [`src/application`](src/application)       | Use cases, aspects and the ports that they need, such as [`ProgressRepository`](src/application/ports/progress-repository.ts). | Layers 1 and 2, and no package                     |
| 3. Interface adapters     | [`src/adapters`](src/adapters)             | Controllers, DTO mappers and the adapter of each port, such as [`SystemClock`](src/adapters/clock/system-clock.ts).            | Layers 1 to 3, and only the package that it adapts |
| 4. Frameworks and drivers | [`src/infrastructure`](src/infrastructure) | Configuration, database connection and the composition root, [`AppModule`](src/infrastructure/app.module.ts).                  | Every layer and any package                        |

`pnpm arch` checks the dependency rule with dependency-cruiser and the rules of [.dependency-cruiser.cjs](.dependency-cruiser.cjs). CI runs it on every pull request. For example, the domain imports only the domain, and the HTTP and persistence adapters never import each other.

### One request through the layers

`POST /v1/progress` syncs the progress of a player:

<img src="docs/architecture/overview/request.png" width="830" alt="The request goes from the app to ProgressController, the aspects, SyncProgressUseCase and PlayerProgress, and DrizzleProgressRepository saves the progress in PostgreSQL.">

<details>
<summary>The five steps, with their code</summary>

1. **Layer 3:** [`ProgressController`](src/adapters/http/progress.controller.ts) reads the bearer token, and [`ProgressDtoMapper`](src/adapters/http/progress-dto.mapper.ts) turns the body into domain values.
2. **Layer 2, aspects:** [`LoggingAspect`](src/application/aspects/logging-aspect.ts) times the call, and [`SessionAspect`](src/application/aspects/session-aspect.ts) checks the token and adds the user to the request.
3. **Layer 2, use case:** [`SyncProgressUseCase`](src/application/progress/sync-progress.use-case.ts) checks each result against its level and asks the `ProgressRepository` port for an update.
4. **Layer 1:** [`PlayerProgress`](src/domain/progress/player-progress.ts) keeps the best score and the best result of each level.
5. **Layer 3:** [`DrizzleProgressRepository`](src/adapters/persistence/drizzle-progress-repository.ts) saves the aggregate in one transaction, and the mapper writes the answer.

</details>

[flows.md](docs/architecture/flows.md) draws this flow, the sign-in and the level update as sequence diagrams. [layers.md](docs/architecture/layers.md) gives the place of each piece.

### Class diagram

This view shows the contract that every use case implements and the aspects that wrap it.

<img src="docs/architecture/classes/views/uc-1-contract.png" width="830" alt="Class view of UseCase, the aspects that decorate it and the SyncProgress input port that binds it.">

<details>
<summary>All the classes, and the views of each layer</summary>

<img src="docs/architecture/classes/all-classes.png" width="830" alt="Every class, interface and type of the API, in one band per Clean layer.">

<img src="docs/architecture/classes/views/domain-2-levels.png" width="830" alt="Class view of the level definitions, with the Strategy of the topologies and the Factory Method of the validators.">

<img src="docs/architecture/classes/views/ad-4-wiring.png" width="830" alt="Class view of AppModule, the ports that it binds and their adapters.">

| Layer             | Views                                                                                                                                                                                                                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Entities       | [Progress](docs/architecture/classes/views/domain-1-progress.png), [levels](docs/architecture/classes/views/domain-2-levels.png), [user](docs/architecture/classes/views/domain-3-user.png), [level result](docs/architecture/classes/views/domain-4-level-result.png), [level values](docs/architecture/classes/views/domain-5-level-values.png) |
| 2. Use cases      | [Contract](docs/architecture/classes/views/uc-1-contract.png), [progress](docs/architecture/classes/views/uc-2-progress.png), [levels](docs/architecture/classes/views/uc-3-levels.png), [account](docs/architecture/classes/views/uc-4-account.png)                                                                                              |
| 3 and 4. Adapters | [Progress store](docs/architecture/classes/views/ad-1-progress-store.png), [level store](docs/architecture/classes/views/ad-2-level-store.png), [HTTP](docs/architecture/classes/views/ad-3-http.png), [wiring](docs/architecture/classes/views/ad-4-wiring.png), [HTTP mappers](docs/architecture/classes/views/ad-5-http-mappers.png)           |
| All layers        | [Sync progress](docs/architecture/classes/views/flow-1-sync-progress.png), [sign-in](docs/architecture/classes/views/flow-2-login.png), [level update](docs/architecture/classes/views/flow-3-update-levels.png)                                                                                                                                  |

</details>

Explore every class in the [interactive explorer](https://hexablock-suite.github.io/.github/diagram/). The editable source is [classes.drawio](docs/architecture/classes.drawio), and [classes.md](docs/architecture/classes.md) explains each view and [each business rule](docs/architecture/classes.md#business-rules).

## Generic Engine

The generic engine lives in the app: see [Generic Engine](https://github.com/Hexablock-Suite/hexablock-app#generic-engine) in hexablock-app. The API has no game engine. Its generic types cover the use cases and the level definitions:

| Type                                                                                               | Bound                                      | Why the bound exists                                                                           |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| [`UseCase<TRequest, TResponse>`](src/application/use-case.ts)                                      | None                                       | The port accepts any request and any response, so one `LoggingAspect` wraps the ten use cases. |
| [`LoggingAspect<TRequest, TValue, TError>`](src/application/aspects/logging-aspect.ts)             | `TError extends { readonly kind: string }` | The aspect logs the `kind` of a failure, so every error type must have one.                    |
| [`LevelDefinition<TSection>`](src/domain/level/level-definition.ts)                                | `TSection extends LevelSection`            | The level asks its section for `mostStars()` and compares two sections with `equals()`.        |
| [`LevelValidator<TSection>`](src/domain/level/level-validator.ts)                                  | `TSection extends LevelSection`            | Each validator creates a section that a `LevelDefinition` can hold.                            |
| [`RankedBoard<T>`](src/domain/progress/ranked-board.ts)                                            | `T extends Rankable<T>`                    | The board sorts the players, so each value must answer `isBetterThan()`.                       |
| [`AuthorizationAspect<TRequest, TValue, TError>`](src/application/aspects/authorization-aspect.ts) | `TRequest extends AuthorizedRequest`       | The aspect reads the `userId` of the request to find the account in the list of level editors. |
| [`Range<T>`](src/domain/shared/range.ts)                                                           | `T extends Ordered<T>`                     | The range compares values with `isAfter()`, so it works for any value that has an order.       |

Each variant binds the level types, or binds none when it has no level files. [`AppModule`](src/infrastructure/app.module.ts) registers one validator per `gameId`:

| Variant    | `gameId`     | `TSection`                                             | Validator                                                             | Progress           |
| ---------- | ------------ | ------------------------------------------------------ | --------------------------------------------------------------------- | ------------------ |
| Hexa Lines | `hexa-lines` | None                                                   | None                                                                  | High score         |
| Hexa Fit   | `hexa-fit`   | [`FitSection`](src/domain/level/fit/fit-section.ts)    | [`FitLevelValidator`](src/domain/level/fit/fit-level-validator.ts)    | Results with stars |
| Hexa Sort  | `hexa-sort`  | [`SortSection`](src/domain/level/sort/sort-section.ts) | [`SortLevelValidator`](src/domain/level/sort/sort-level-validator.ts) | Results with stars |
| Hexa Merge | `hexa-merge` | None                                                   | None                                                                  | High score         |

`gameId` is the dimension of progress and leaderboards. [`ProgressKey`](src/domain/progress/progress-key.ts) joins it with the user, and each board filters by it. The use cases of progress and leaderboards take it as a parameter, so no use case is repeated per game.

<img src="docs/architecture/extensibility/views/ext-1-overview.png" width="830" alt="The use cases and their ports in the center, with the extension points of the API around them.">

[docs/EXTENSIBILITY.md](docs/EXTENSIBILITY.md) lists, for a new variant, topology, database or aspect, the class to add and the file that registers it.

## Design Patterns

The API uses five patterns, each one for a problem of this code.

| Pattern        | Problem that it solves here                                                        | Main class                                                    |
| -------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Strategy       | Cells turn and move in a different way on hexagons, squares and triangles.         | [`Topology`](src/domain/level/topology.ts)                    |
| Factory Method | Each variant with levels has its own section type.                                 | [`LevelValidator`](src/domain/level/level-validator.ts)       |
| Decorator      | Logging, session and authorization must stay out of the use cases.                 | [`UseCaseAspect`](src/application/aspects/use-case-aspect.ts) |
| Adapter        | The use cases must not depend on the database, the clock or the token library.     | [`SystemClock`](src/adapters/clock/system-clock.ts)           |
| Singleton      | The whole API shares one instance of each adapter, through single-scope injection. | [`AppModule`](src/infrastructure/app.module.ts)               |

The Abstract Factory of the suite is in the app, with one factory per variant. [patterns.md](docs/architecture/patterns.md) lists every class of each pattern and the view that draws it.

<details>
<summary>Strategy: <code>Topology</code></summary>

[topology.ts](src/domain/level/topology.ts) declares the strategy:

```ts
export interface Topology {
  // Tells if a coordinate is a cell of this topology, for example [q, r] on hex.
  holds(cell: Coordinate): boolean;

  // Gives the cell that a cell of this topology becomes when it turns around
  // the origin by a count of steps of this topology.
  turn(cell: Coordinate, rotation: Rotation): Coordinate;
  // ...
  move(cell: Coordinate, at: Coordinate): Coordinate;
}
```

[fit-piece.ts](src/domain/level/fit/fit-piece.ts) uses the topology that it gets and names no concrete class:

```ts
  coveredCells(rotation: Rotation, at: Coordinate, topology: Topology): readonly Coordinate[] {
    return this.cells.map((cell) => topology.move(topology.turn(cell, rotation), at));
  }
```

</details>

<details>
<summary>Factory Method: <code>LevelValidator</code></summary>

[level-validator.ts](src/domain/level/level-validator.ts) declares the factory method, `sectionOf()`:

```ts
export interface LevelValidator<TSection extends LevelSection> {
  // ...
  sectionOf(raw: unknown, topology: TopologyId): Result<TSection, LevelProblem>;
}
```

[sort-level-validator.ts](src/domain/level/sort/sort-level-validator.ts) decides which section it creates:

```ts
export class SortLevelValidator implements LevelValidator<SortSection> {
  // ...
  sectionOf(raw: unknown, _topology: TopologyId): Result<SortSection, LevelProblem> {
    return SortSection.of(raw);
  }
}
```

</details>

<details>
<summary>Decorator: <code>UseCaseAspect</code></summary>

[use-case-aspect.ts](src/application/aspects/use-case-aspect.ts) implements `UseCase` and keeps the use case that it wraps:

```ts
export abstract class UseCaseAspect<TRequest, TResponse> implements UseCase<TRequest, TResponse> {
  constructor(protected readonly inner: UseCase<TRequest, TResponse>) {}

  execute(request: TRequest): Promise<TResponse> {
    return this.inner.execute(request);
  }
}
```

[authorization-aspect.ts](src/application/aspects/authorization-aspect.ts) adds one check before the inner call:

```ts
  override execute(request: TRequest): Promise<Result<TValue, TError | NotALevelEditor>> {
    if (!this.editors.includes(request.userId)) {
      return Promise.resolve(err({ kind: 'not-a-level-editor', userId: request.userId }));
    }
    return super.execute(request);
  }
```

</details>

<details>
<summary>Adapter: <code>SystemClock</code></summary>

[clock.ts](src/application/ports/clock.ts) declares the port:

```ts
export interface Clock {
  now(): SyncInstant;
}
```

[system-clock.ts](src/adapters/clock/system-clock.ts) adapts `Date.now()` to it:

```ts
export class SystemClock implements Clock {
  now(): SyncInstant {
    const instant = SyncInstant.of(Date.now());
    if (!instant.ok) {
      throw new Error(`The system clock breaks the rule ${instant.error}.`);
    }
    return instant.value;
  }
}
```

</details>

<details>
<summary>Singleton: one shared instance in <code>AppModule</code></summary>

Nest creates one `DrizzleLeaderboardReader`, and [app.module.ts](src/infrastructure/app.module.ts) gives that instance to two ports:

```ts
    {
      provide: DrizzleLeaderboardReader,
      inject: [DATABASE],
      useFactory: (database: Database) => new DrizzleLeaderboardReader(database),
    },
    { provide: GLOBAL_BOARD_READER, useExisting: DrizzleLeaderboardReader },
    { provide: LEVEL_BOARD_READER, useExisting: DrizzleLeaderboardReader },
```

</details>

## SOLID Principles

Each principle has one example from the code of the API.

- **Single responsibility:** [SyncProgressUseCase](src/application/progress/sync-progress.use-case.ts) only syncs progress. [LoggingAspect](src/application/aspects/logging-aspect.ts) writes the log, so a change of the log never touches the use case.

  <details>
  <summary>Code: the constructor takes no logger</summary>

  ```ts
    constructor(
      private readonly progress: ProgressRepository,
      private readonly levels: LevelFinder,
      private readonly clock: Clock,
    ) {}
  ```

  </details>

- **Open/closed:** a new variant with levels adds its section and its [LevelValidator](src/domain/level/level-validator.ts), and registers it in [AppModule](src/infrastructure/app.module.ts). The use cases, the ports and [LevelDefinition](src/domain/level/level-definition.ts) do not change.

  <details>
  <summary>Code: one entry per variant</summary>

  ```ts
  function levelValidators(): LevelValidators {
    // ...
    return LevelValidators.of([
      [
        fit.value,
        new FitLevelValidator(
          Topologies.of([
            [hex.value, new HexTopology()],
            [square.value, new SquareTopology()],
            [triangle.value, new TriangleTopology()],
          ]),
        ),
      ],
      [sort.value, new SortLevelValidator()],
    ]);
  }
  ```

  </details>

- **Liskov substitution:** [SyncProgressUseCase](src/application/progress/sync-progress.use-case.ts) works the same with [DrizzleProgressRepository](src/adapters/persistence/drizzle-progress-repository.ts) in production and with [InMemoryProgressRepository](test/support/in-memory-progress-repository.ts) in the tests.

  <details>
  <summary>Code: two implementations of one port</summary>

  ```ts
  export class DrizzleProgressRepository implements ProgressRepository {
  ```

  ```ts
  export class InMemoryProgressRepository implements ProgressRepository {
  ```

  </details>

- **Interface segregation:** [LevelRepository](src/application/ports/level-repository.ts) joins four small roles, and each use case takes only its own. The progress sync takes [LevelFinder](src/application/ports/level-repository.ts), so it cannot list or update levels.

  <details>
  <summary>Code: one role per client</summary>

  ```ts
  export interface LevelRepository extends LevelLister, LevelHolder, LevelFinder, LevelUpdater {}
  ```

  </details>

- **Dependency inversion:** the application owns the [ProgressRepository](src/application/ports/progress-repository.ts) port, and [DrizzleProgressRepository](src/adapters/persistence/drizzle-progress-repository.ts) implements it. Only [AppModule](src/infrastructure/app.module.ts) knows both.

  <details>
  <summary>Code: the binding in the composition root</summary>

  ```ts
      {
        provide: PROGRESS_REPOSITORY,
        inject: [DATABASE],
        useFactory: (database: Database): ProgressRepository =>
          new DrizzleProgressRepository(database),
      },
  ```

  </details>

## AOP

The aspects are decorators over the `UseCase` port, written without an AOP library. Each aspect implements the same interface as the use case that it wraps, so the use case holds no code of the aspect. The aspects live in [src/application/aspects](src/application/aspects).

<img src="docs/architecture/overview/aspects.png" width="830" alt="LoggingAspect wraps SessionAspect, AuthorizationAspect and UpdateLevels. A player who is no level editor gets 403, a call with no token gets 401, and the log keeps the three calls.">

| Aspect                                                                   | What it does                                                 | Use cases that it wraps   |
| ------------------------------------------------------------------------ | ------------------------------------------------------------ | ------------------------- |
| [`LoggingAspect`](src/application/aspects/logging-aspect.ts)             | Logs the name, the outcome and the duration of each call.    | All ten                   |
| [`SessionAspect`](src/application/aspects/session-aspect.ts)             | Checks the session token, so only a signed-in player passes. | The six that need a token |
| [`AuthorizationAspect`](src/application/aspects/authorization-aspect.ts) | Lets only a level editor pass.                               | `UpdateLevelsUseCase`     |

[`AppModule`](src/infrastructure/app.module.ts) composes the chain from the outside in. The log is outside both checks, so a rejected call leaves an entry too:

```ts
        new LoggingAspect(
          new SessionAspect(
            new AuthorizationAspect(
              new UpdateLevelsUseCase(levels, validators),
              readLevelEditors(),
            ),
            authenticate,
            requestOfSessionUser,
          ),
          'UpdateLevels',
          logger,
          stopwatch,
        ),
```

Each aspect works for the four variants, because `gameId` is data of the request. `pnpm arch` fails when a use case imports the [`Logger`](src/application/ports/logger.ts) port. [patterns.md](docs/architecture/patterns.md#the-aspects-in-detail) lists the chain of each use case and what each log entry holds.

## Getting Started

Four steps run the API with a local database. You need Node 26.13.1 (the version of [.node-version](.node-version)), [pnpm](https://pnpm.io/installation) and Docker for the local PostgreSQL.

1. Install the dependencies:

   ```bash
   pnpm install
   ```

2. Create `.env`, set `JWT_SECRET` to a random value of at least 32 characters, and load the file:

   ```bash
   cp .env.example .env
   set -a && . ./.env && set +a
   ```

3. Start the database and apply the migrations:

   ```bash
   docker compose up -d --wait
   export DATABASE_URL=postgres://hexablock:hexablock@localhost:5432/hexablock
   pnpm db:migrate
   ```

4. Run the API:

   ```bash
   pnpm start:dev
   ```

Swagger opens at <http://localhost:3000/docs>, and `GET /v1/health` answers at <http://localhost:3000/v1/health>.

[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) covers each environment variable, the level editors, the rate limit, the migrations and [the reset of a local database](docs/DEVELOPMENT.md#reset-the-local-database). [docs/DEPLOY.md](docs/DEPLOY.md) covers the publication on Render.

## Running Tests

`pnpm test` runs every test except the contract tests, and it needs no database.

```bash
pnpm test        # unit, integration, gate and endpoint tests
pnpm test:fast   # only the unit tests, for quick feedback
pnpm test:e2e    # only the endpoint tests
pnpm test:cov    # unit, integration and gate tests with coverage
pnpm verify      # lint, format, types, tests, architecture and the generated files
```

| Kind        | What it checks                                                                             | Where                                              |
| ----------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| Unit        | The rules, through the use cases, the aspects, the domain service and the aggregate roots. | [test/unit](test/unit), [test/domain](test/domain) |
| Integration | The chain of aspects that `AppModule` builds for the level update.                         | [test/integration](test/integration)               |
| End to end  | Each route with an HTTP client, and the save and read of progress in the four variants.    | [`test/*.e2e-spec.ts`](test)                       |
| Contract    | The Pact contract of hexablock-app against this API. CI runs it on every pull request.     | [scripts/contract](scripts/contract)               |
| Gates       | The shape of the repository: domain surface, documents and generated diagrams.             | [test/gates](test/gates)                           |

The tests run on doubles of the ports, so no test connects to PostgreSQL. Each test has the name `should_<result>_when_<condition>`, and the behavior tests read as Given, When, Then.

[docs/TESTING.md](docs/TESTING.md) explains the doubles, the contract tests, the files without a unit test and the checks that only CI runs.

## AI Usage Documentation

The team worked with Claude Code and OpenCode on the code, the tests and the documents. [AI_USAGE.md](AI_USAGE.md) gives the role of each tool and one entry per significant use: the prompt, the pull requests, the lessons and what the team changed. [docs/ai-usage-log.md](docs/ai-usage-log.md) has one row per task.

## Contributing

[AGENTS.md](AGENTS.md) lists every rule of the repository and the gate that checks it.

1. Create a branch from `main`.
2. Write each commit in English with [Conventional Commits](https://www.conventionalcommits.org), for example `feat(levels): add the triangle topology`. A Git hook and CI run commitlint.
3. Run `pnpm verify` before you push, and update the documents that your change touches.
4. Log the AI help in [docs/ai-usage-log.md](docs/ai-usage-log.md) and [AI_USAGE.md](AI_USAGE.md).
5. Open a pull request against `main` with the template. Merge it with a merge commit when the `verify` and `contract` jobs are green.

[CHANGELOG.md](CHANGELOG.md) lists the changes of each version.

## License

[MIT](LICENSE). Copyright (c) 2026 HexaBlock Suite contributors.
