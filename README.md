<!-- The banner comes from brand/tools/profile-assets/gen.py --repo hexablock-api in Hexablock-Suite/.github. Regenerate it there; do not edit the SVG files by hand. -->
<img src="docs/assets/banner-light.svg" alt="HexaBlock API. REST backend: users, progress, leaderboards and level definitions, with Drizzle and OpenAPI docs." width="100%">

The [docs of the suite](https://hexablock-suite.github.io/.github/docs/), the [docs of this repository](https://hexablock-suite.github.io/.github/docs/hexablock-api/) and the [class diagram explorer](https://hexablock-suite.github.io/.github/diagram/) are on the [HexaBlock Suite site](https://hexablock-suite.github.io/.github/).

# HexaBlock API

## Project Title & Badges

[![hexablock-api CI](https://github.com/Hexablock-Suite/hexablock-api/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Hexablock-Suite/hexablock-api/actions/workflows/ci.yml)
[![Types of tests: unit, integration, end to end, contract](https://img.shields.io/badge/tests-unit%20%7C%20integration%20%7C%20e2e%20%7C%20contract-2ea44f?style=flat-square&labelColor=262830)](#running-tests)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square&labelColor=262830)](LICENSE)

REST backend: users, progress, leaderboards and level definitions, with Drizzle and OpenAPI docs.

## Description

HexaBlock API is the REST backend of the four HexaBlock puzzle games: Hexa Lines, Hexa Fit, Hexa Sort
and Hexa Merge. The client app, [hexablock-app](https://github.com/Hexablock-Suite/hexablock-app),
plays the games and works offline. The API keeps what players share across devices and with other
players: the accounts, the progress of each player in each game, the global and per-level
leaderboards, and the level definitions of Fit and Sort, so new levels reach players without an app
update. Every HTTP error has one body shape, `ErrorDto`.

The stack is TypeScript on Node 26 with pnpm. NestJS serves HTTP, with `@nestjs/jwt` for the session
tokens and `@nestjs/swagger` for the OpenAPI document at `/docs`. Drizzle ORM talks to PostgreSQL.
Vitest runs the tests, with doubles in place of the database, and Pact checks the contract with the
app. Render hosts the API with a Neon database ([docs/DEPLOY.md](docs/DEPLOY.md)).

[docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) lists the functional requirements of statement §5.2
(API-FR-01 to API-FR-06) and the decisions behind them. Swagger at `/docs` and the committed
[openapi/openapi.json](openapi/openapi.json) list every route. [docs/architecture/](docs/architecture/)
draws the design of this code.

## Architecture

The API follows Clean Architecture with four layers (statement §3.4). Every source dependency
points toward the domain.

[![The four Clean layers as concentric rings: the entities in the centre, then the use cases with their ports on the border, the interface adapters with the adapter of each port, and the frameworks and drivers outside](docs/architecture/layers/views/layers-1-rings.png)](docs/architecture/layers/views/layers-1-rings.png)

Click the image to open it at full size. [`docs/architecture/layers.md`](docs/architecture/layers.md) lists the same ports and adapters as text, in «Where each piece lives».

| Layer                      | Folder                                                                      | What lives there                                                                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. Domain (entities)       | `src/domain`                                                                | Entities and value objects, such as `PlayerProgress` and `LevelDefinition`.                                                                                        |
| 2. Application (use cases) | `src/application`                                                           | Use cases, their input ports and the output ports that the adapters implement.                                                                                     |
| 3. Interface adapters      | `src/adapters` (`http`, `persistence`, `jwt`, `crypto`, `clock`, `logging`) | Every adapter of a port: Nest controllers, DTOs and mappers; Drizzle repositories and the schema; the clock, the logger, the token signer and the password hasher. |
| 4. Frameworks and drivers  | `src/infrastructure`                                                        | Glue code only: Nest modules, the configuration, the database connection and `AppModule`.                                                                          |

- **Ports live in the application layer (Q10).** For example, the `Clock` port is in
  [src/application/ports/clock.ts](src/application/ports/clock.ts). The domain never imports a
  port: a use case reads the instant and passes it to the domain as a parameter.
- **Every adapter of a port lives in layer 3 (#212, option C).** [SystemClock](src/adapters/clock/system-clock.ts)
  implements `Clock`. The Drizzle repositories in `src/adapters/persistence` implement the
  repository ports of users, progress and levels. Layer 4 keeps glue code only.
- **`AppModule` is the composition root.** [src/infrastructure/app.module.ts](src/infrastructure/app.module.ts)
  binds each port to one adapter. `src/main.ts` only starts the app.
- **The domain hides its state.** `PlayerProgress` has no getter: it delivers its parts to the
  border with `deliverTo()` (decision 2 of `classes.md`). A value object keeps its value private and
  delivers it to a receiver with `deliverTo()`; no operation returns it, and only the adapters
  of layers 3 and 4 receive it (decision 15 of `classes.md`,
  [#90](https://github.com/Hexablock-Suite/hexablock-api/issues/90)). `User` has no public
  field and no public constructor: `User.register()` and `User.restore()` build it, it delivers
  its parts to the border with `deliverTo()`, and `User.passwordMatches()` checks a `PasswordAttempt`
  through `PasswordVerifier`, an interface of the domain that the `PasswordHasher` port extends
  (decision 16 of `classes.md`,
  [#91](https://github.com/Hexablock-Suite/hexablock-api/issues/91)).
- **A gate enforces the layers.** `pnpm arch` runs dependency-cruiser with the rules in
  [.dependency-cruiser.cjs](.dependency-cruiser.cjs): `domain-imports-only-domain`,
  `domain-imports-no-cycle`, `domain-folder-imports-no-subfolder`, `application-imports-only-domain`, `adapters-never-import-infrastructure`,
  `http-adapters-never-import-persistence`, `persistence-adapters-never-import-http`,
  `persistence-adapters-never-import-nest`, `http-adapters-import-only-nest`,
  `persistence-adapters-import-only-drizzle` and `other-adapters-import-no-package`. Each folder of
  layer 3 imports only the library that it adapts, and the HTTP and persistence adapters never
  import each other. No file of `src/domain` reaches itself through its imports, and a shared file
  of a domain folder never imports a subfolder of that folder (#221).
  `pnpm arch` checks them.

Full layer diagram and the place of each piece: [docs/architecture/layers.md](docs/architecture/layers.md).
Classes per layer: [docs/architecture/classes.md](docs/architecture/classes.md). The id, the type, the owner,
the layer and the test cases of each business rule:
[the table «Business rules»](docs/architecture/classes.md#business-rules). Extension points:
[docs/architecture/extensibility.md](docs/architecture/extensibility.md). The class to add and the file that
registers it, per axis: [docs/EXTENSIBILITY.md](docs/EXTENSIBILITY.md).
How one request crosses the layers, as a class view and a sequence diagram:
[docs/architecture/flows.md](docs/architecture/flows.md).

### Class diagram

![All classes of the API in four Clean layer bands, with the frameworks and drivers at the top and the entities at the bottom, and every class, interface and type with its members and its lines](docs/architecture/classes/all-classes.png)

This image is page 1 of [classes.drawio](docs/architecture/classes.drawio): every class, interface
and type of the model once, by layer. The title of the image names the commit of the code that it
shows. The image is large: open it at full size to read the class names.
[docs/architecture/classes.md](docs/architecture/classes.md) draws each part in smaller views and
gives the reasons.

The image of all the classes does not mark the patterns. The three views below do.

![View 1.2, the level schema: a Strategy plate behind Topology, its three topologies and Topologies, and a Factory Method plate behind LevelValidator, FitLevelValidator and SortLevelValidator](docs/architecture/classes/views/domain-2-levels.png)

[View 1.2](docs/architecture/classes.md#view-12-the-level-schema), the level schema. `Topology` is a
Strategy: each level topology holds, turns and moves a cell in its own way. `LevelValidator` is a
Factory Method: each validator creates the section of its game.

![View 2.1, the use case contract: a Decorator plate behind UseCaseAspect, LoggingAspect, AuthorizationAspect and SessionAspect, which wrap the UseCase interface](docs/architecture/classes/views/uc-1-contract.png)

[View 2.1](docs/architecture/classes.md#view-21-the-use-case-contract-and-its-aspects), the use case
contract. The aspects are a Decorator over `UseCase`. `SessionAspect` changes the type of the
request, so it is not a plain Decorator (decision 14 of `classes.md`).

![View 3.4, wiring: AppModule with its bindings, an Adapter plate behind SystemClock, ScryptPasswordHasher and JwtTokenIssuer, and a note that names the single-scope injection as the Singleton](docs/architecture/classes/views/ad-4-wiring.png)

[View 3.4](docs/architecture/classes.md#view-34-wiring), wiring. `SystemClock`,
`ScryptPasswordHasher` and `JwtTokenIssuer` are Adapters of the ports of layer 2. The note names the
single-scope injection of `AppModule` as the Singleton.

### Generic input port and values

Three generic types of the API are not part of a game engine, and no variant binds them. The input
port is one of them, and it lives in layer 2:

- **[`UseCase<TRequest, TResponse>`](src/application/use-case.ts)** is the one generic input port. Every use case binds it, and
  every failure type has a `kind`, so one aspect class wraps any use case.
- **[`Result<T, E>`](src/domain/shared/result.ts)** carries an expected failure as a value, never as an exception.
- **[`Range<T>`](src/domain/shared/range.ts)** is a closed interval over a value that orders itself
  (`T extends Ordered<T>`), with `contains(value: T): boolean`. The username (3 to 32) and password
  (8 to 128) length limits are the `Range<CharacterCount>` values `USERNAME_LENGTH` in
  `src/domain/shared` and `PASSWORD_LENGTH` in `src/domain/user`. `CharacterCount` counts code points, so an emoji is one
  character. The value objects ask the ranges, and the ranges deliver their bounds to the HTTP error messages and `CredentialsDto`. The professor modeled the limits
  of the statement as a generic range with a contains method in the session of 2026-11-06.

### Extension axes

![The extension axes of the API, not an engine: UseCase and the use cases with their ports in the center, and around them the plates of the drivers, the HTTP controllers, the database adapters, the aspects, the level validators and the topologies; the extension points are red: UseCase, the driver ports, the output ports, LevelValidator and Topology](docs/architecture/extensibility/views/ext-1-overview.png)

[View 1 of the extensibility diagram](docs/architecture/extensibility.md#view-1-the-core-and-its-extension-axes)
shows the extension axes of the API. It does not show an engine: the API has no game engine, so the
application core is in the center: `UseCase`, the use cases and their ports. Each plate
around it is one extension axis. [docs/EXTENSIBILITY.md](docs/EXTENSIBILITY.md) gives, per axis, the
class to add and the file that registers it.

## Generic Engine

The API has no game engine; the generic engine lives in the app, as the section
[Generic Engine](https://github.com/Hexablock-Suite/hexablock-app#generic-engine) of the README of
hexablock-app explains. The API stores the level definitions that the engine plays, with two
generic types (decision D6). They are the only types of the API that change with the variant:

- **[`LevelDefinition<TSection extends LevelSection = LevelSection>`](src/domain/level/level-definition.ts)** holds the common part
  (`gameId`, `levelId`, `order`, `version`, `topology`) and one typed section per `gameId` (DS-6).
  The table below gives `TSection` for each variant. The bound is
  on the class because the class holds the section in a field of type `TSection` and asks it
  `mostStars()`, the count of its star thresholds; `LevelSection` is the interface of every
  section. The default `LevelSection` names a level of any game, so a list of levels of several
  games is a `LevelDefinition[]`: only the validator of each game knows its section type (#222).
- **[`LevelValidator<TSection extends LevelSection>`](src/domain/level/level-validator.ts)** creates the section of one game, a Factory
  Method, and the section checks its shape and its rules, for example the A5 check of a Fit level.
  [`LevelValidators`](src/domain/level/level-validators.ts) registers one validator per `gameId`. The bound says that each validator creates
  a section that a `LevelDefinition` can hold, so `LevelValidators` keeps every one as a
  `LevelValidator<LevelSection>` and builds the level
  from it.

[`levelValidators()`](src/infrastructure/app.module.ts) of the composition root binds the two types
for each variant:

| Variant    | `gameId`     | Section type: `TSection`                               | Validator                                                                                                                                                                                                   |
| ---------- | ------------ | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hexa Fit   | `hexa-fit`   | [`FitSection`](src/domain/level/fit/fit-section.ts)    | [`FitLevelValidator`](src/domain/level/fit/fit-level-validator.ts) implements `LevelValidator<FitSection>`. It finds the `Topology` of the level in `Topologies`, because A5 turns the pieces by its steps. |
| Hexa Sort  | `hexa-sort`  | [`SortSection`](src/domain/level/sort/sort-section.ts) | [`SortLevelValidator`](src/domain/level/sort/sort-level-validator.ts) implements `LevelValidator<SortSection>`. No rule of the Sort section needs the topology.                                             |
| Hexa Lines | `hexa-lines` | None: no level files                                   | None: `LevelValidators.check()` gives `game-without-levels` (API-FR-04).                                                                                                                                    |
| Hexa Merge | `hexa-merge` | None: no level files                                   | None: `LevelValidators.check()` gives `game-without-levels` (API-FR-04).                                                                                                                                    |

A new variant with level files adds a section type, a validator, one entry in the composition root
and one section DTO. The use cases, the aggregate and the ports do not change, and a section rule of
its own adds a `LevelProblem` code ([docs/EXTENSIBILITY.md](docs/EXTENSIBILITY.md) lists the files).
See [docs/architecture/extensibility.md](docs/architecture/extensibility.md)
and views 1.2 and 2.3 of [docs/architecture/classes.md](docs/architecture/classes.md).

## Design Patterns

Each pattern below is code. The Source column links the files that implement it, and the
Design column links the view of [classes.md](docs/architecture/classes.md#patterns) that draws it.
One subsection per pattern follows the table, with a fragment copied from `src/`.

| Pattern                            | Classes                                                                                                              | Quality it protects                                           | Reason                                                                                                                                                                                  | Source                                                                                                                                                                                                                                                                                                                         | Design                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Strategy                           | `Topology`; `HexTopology`, `SquareTopology`, `TriangleTopology`; `Topologies` picks one by `topology`                | Extensibility: a new topology adds one class                  | Each topology swaps the cells, the turn and the move of the Fit check (§3.3, §8, D4, A5).                                                                                               | [topology.ts](src/domain/level/topology.ts), [hex-topology.ts](src/domain/level/hex-topology.ts), [square-topology.ts](src/domain/level/square-topology.ts), [triangle-topology.ts](src/domain/level/triangle-topology.ts), [topologies.ts](src/domain/level/topologies.ts)                                                    | [view 1.2](docs/architecture/classes.md#view-12-the-level-schema)                      |
| Factory Method                     | `LevelValidator`, `FitLevelValidator`, `SortLevelValidator`, `LevelSection`; `LevelValidators` picks one by `gameId` | Extensibility: a new variant adds one creator and one section | `sectionOf()` of each `LevelValidator` decides which section it creates (DS-6, API-FR-04, A5).                                                                                          | [level-validator.ts](src/domain/level/level-validator.ts), [fit-level-validator.ts](src/domain/level/fit/fit-level-validator.ts), [sort-level-validator.ts](src/domain/level/sort/sort-level-validator.ts), [level-section.ts](src/domain/level/level-section.ts), [level-validators.ts](src/domain/level/level-validators.ts) | [view 1.2](docs/architecture/classes.md#view-12-the-level-schema)                      |
| Decorator                          | `UseCaseAspect`, `LoggingAspect`, `AuthorizationAspect`, `SessionAspect`                                             | Separation: no cross-cutting code inside a use case           | An aspect of §3.5 wraps any use case and adds no code to it (API-NFR-07, A2). Q12 put the aspects in layer 2. `SessionAspect` changes the request type, so it is not a plain Decorator. | [use-case-aspect.ts](src/application/aspects/use-case-aspect.ts), [logging-aspect.ts](src/application/aspects/logging-aspect.ts), [authorization-aspect.ts](src/application/aspects/authorization-aspect.ts), [session-aspect.ts](src/application/aspects/session-aspect.ts)                                                   | [view 2.1](docs/architecture/classes.md#view-21-the-use-case-contract-and-its-aspects) |
| Adapter                            | The Drizzle repositories; `SystemClock`, `ScryptPasswordHasher`, `JwtTokenIssuer`                                    | Replaceability: a new database engine or driver               | A new database engine means new adapters, and the use cases do not change (§3.3, §3.4, §8).                                                                                             | [src/adapters/persistence](src/adapters/persistence), [system-clock.ts](src/adapters/clock/system-clock.ts), [scrypt-password-hasher.ts](src/adapters/crypto/scrypt-password-hasher.ts), [jwt-token-issuer.ts](src/adapters/jwt/jwt-token-issuer.ts)                                                                           | [views 3.1, 3.2, 3.4](docs/architecture/classes.md#part-3-adapters-and-drivers)        |
| Singleton (single-scope injection) | `AppModule` and its providers                                                                                        | Consistency: one shared instance of each adapter              | One instance of each adapter for the whole API (§3.3).                                                                                                                                  | [app.module.ts](src/infrastructure/app.module.ts)                                                                                                                                                                                                                                                                              | [view 3.4](docs/architecture/classes.md#view-34-wiring)                                |

Abstract Factory is also mandatory in §3.3. The app holds it, one factory per variant. The API
does not use it: `LevelValidator` is a Factory Method, which creates one product, the section of a
variant, and not a family of products (decision 8 of `classes.md`).

### Strategy

[topology.ts](src/domain/level/topology.ts) declares the interface, and
[fit-piece.ts](src/domain/level/fit/fit-piece.ts) calls it:

```ts
export interface Topology {
  // Tells if a coordinate is a cell of this topology, for example [q, r] on hex.
  holds(cell: Coordinate): boolean;

  // Gives the cell that a cell of this topology becomes when it turns around
  // the origin by a count of steps of this topology.
  turn(cell: Coordinate, rotation: Rotation): Coordinate;

  // Gives the cell that a cell of this topology becomes when it moves by the
  // offset `at` of a placement. Each topology says what an offset counts, so
  // a move on triangles keeps the orientation of each cell (#229).
  move(cell: Coordinate, at: Coordinate): Coordinate;
}
```

```ts
  coveredCells(rotation: Rotation, at: Coordinate, topology: Topology): readonly Coordinate[] {
    return this.cells.map((cell) => topology.move(topology.turn(cell, rotation), at));
  }
```

`Topology` is the Strategy interface, with one class for each topology. The call
`topology.move(topology.turn(cell, rotation), at)` is the substitution: `FitPiece` runs the
algorithms of the `Topology` that it gets, and it names no concrete class.

### Factory Method

[level-validator.ts](src/domain/level/level-validator.ts) declares the creator, and
[sort-level-validator.ts](src/domain/level/sort/sort-level-validator.ts) is one concrete creator:

```ts
export interface LevelValidator<TSection extends LevelSection> {
  // Builds the section of a level of its game from the section as it
  // arrives. The topology of the level comes with it, because a rule of the
  // section can need it: A5 rotates the Fit pieces by the steps of the
  // topology (decision 6).
  sectionOf(raw: unknown, topology: TopologyId): Result<TSection, LevelProblem>;
}
```

```ts
export class SortLevelValidator implements LevelValidator<SortSection> {
  // No rule of the Sort section needs the topology, so the section does not
  // get it. A failed section gives its own level problem: a negative star
  // threshold gives invalid-stars, never a thrown error.
  sectionOf(raw: unknown, _topology: TopologyId): Result<SortSection, LevelProblem> {
    return SortSection.of(raw);
  }
}
```

`LevelValidator.sectionOf()` is the factory method, and `LevelSection` is the product.
`SortLevelValidator` decides which section it creates: its `sectionOf()` creates a `SortSection`.

### Decorator

[use-case-aspect.ts](src/application/aspects/use-case-aspect.ts) is the abstract Decorator, and
[app.module.ts](src/infrastructure/app.module.ts) gives `UPDATE_LEVELS` this chain:

```ts
export abstract class UseCaseAspect<TRequest, TResponse> implements UseCase<TRequest, TResponse> {
  constructor(protected readonly inner: UseCase<TRequest, TResponse>) {}

  execute(request: TRequest): Promise<TResponse> {
    return this.inner.execute(request);
  }
}
```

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

`UseCaseAspect` implements `UseCase` and keeps the `inner` use case that it wraps. The nesting is
the wrapping order, from the outside in: `LoggingAspect`, `SessionAspect` (not a plain Decorator,
because it changes the request type), `AuthorizationAspect` and `UpdateLevelsUseCase`.

### Adapter

[clock.ts](src/application/ports/clock.ts) declares the port, and
[system-clock.ts](src/adapters/clock/system-clock.ts) is one adapter:

```ts
export interface Clock {
  now(): SyncInstant;
}
```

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

`SystemClock` is the Adapter: it turns the system clock, `Date.now()`, into the `Clock` port that
the application calls.

### Singleton (single-scope injection)

[app.module.ts](src/infrastructure/app.module.ts) binds one reader to two ports:

```ts
    {
      provide: DrizzleLeaderboardReader,
      inject: [DATABASE],
      useFactory: (database: Database) => new DrizzleLeaderboardReader(database),
    },
    { provide: GLOBAL_BOARD_READER, useExisting: DrizzleLeaderboardReader },
    { provide: LEVEL_BOARD_READER, useExisting: DrizzleLeaderboardReader },
```

Nest creates one instance of the `DrizzleLeaderboardReader` provider: that is the single-scope
injection. Each `useExisting` entry gives that same instance to a port token, so both board reader
ports share it.

## SOLID Principles

Each principle has one example from the progress slice. Each link opens the source file. Each snippet
is a copy of lines of one linked file.

- **Single responsibility:** [LoggingAspect](src/application/aspects/logging-aspect.ts) only
  logs each call, so [SyncProgressUseCase](src/application/progress/sync-progress.use-case.ts)
  holds no logging code.

  ```ts
    constructor(
      private readonly progress: ProgressRepository,
      private readonly levels: LevelFinder,
      private readonly clock: Clock,
    ) {}
  ```

- **Open/closed:** a new cross-cutting concern that keeps the request type extends
  [UseCaseAspect](src/application/aspects/use-case-aspect.ts) and changes one binding in
  [AppModule](src/infrastructure/app.module.ts); no use case changes, as `LoggingAspect` showed.

  ```ts
  export abstract class UseCaseAspect<TRequest, TResponse> implements UseCase<TRequest, TResponse> {
    constructor(protected readonly inner: UseCase<TRequest, TResponse>) {}

    execute(request: TRequest): Promise<TResponse> {
      return this.inner.execute(request);
    }
  }
  ```

- **Liskov substitution:** [SyncProgressUseCase](src/application/progress/sync-progress.use-case.ts)
  takes any [ProgressRepository](src/application/ports/progress-repository.ts):
  [DrizzleProgressRepository](src/adapters/persistence/drizzle-progress-repository.ts) in
  production and [InMemoryProgressRepository](test/support/in-memory-progress-repository.ts) in the
  use case tests, with no change in the use case.

  ```ts
    async find(key: ProgressKey): Promise<PlayerProgress | null> {
      const rows = this.rowsByKey.get(textOf(receiveProgressKeyOf(key)));
      return rows === undefined
        ? null
        : ProgressRowMapper.toAggregate(rows.progress, rows.levelResults);
    }
  ```

- **Interface segregation:** the [SyncProgress](src/application/progress/sync-progress.use-case.ts)
  input port has one `execute` method, and
  [ProgressController](src/adapters/http/progress.controller.ts) depends only on
  [ProtectedSyncProgress and ProtectedGetProgress](src/application/aspects/protected-ports.ts), the
  two ports it calls. `SyncProgressUseCase` holds only
  [LevelFinder](src/application/ports/level-repository.ts), the one role of `LevelRepository`
  that a sync calls (#193).

  ```ts
    constructor(
      @Inject(SYNC_PROGRESS) private readonly syncProgress: ProtectedSyncProgress,
      @Inject(GET_PROGRESS) private readonly getProgress: ProtectedGetProgress,
    ) {}
  ```

- **Dependency inversion:** the application owns the
  [ProgressRepository](src/application/ports/progress-repository.ts) port,
  [DrizzleProgressRepository](src/adapters/persistence/drizzle-progress-repository.ts) implements
  it, and [AppModule](src/infrastructure/app.module.ts) binds one to the other.

  ```ts
      {
        provide: PROGRESS_REPOSITORY,
        inject: [DATABASE],
        useFactory: (database: Database): ProgressRepository =>
          new DrizzleProgressRepository(database),
      },
  ```

## AOP

Two aspects of §3.5 extend one abstract decorator (API-NFR-07). `LoggingAspect` records each call: its
entry holds the use case, the outcome and the duration. `AuthorizationAspect` lets only a level editor
reach the level update. `UseCaseAspect` implements `UseCase`, the generic interface that each input
port binds, and both aspects extend it ([View 2.1](docs/architecture/classes.md#view-21-the-use-case-contract-and-its-aspects)).
They are custom decorators or proxies, never Nest interceptors, because `src/application`
imports no package (rule R-application-pure).

The aspects live in the application layer: **Q12** in [layers.md](docs/architecture/layers.md#resolved-questions).
In the session of 2026-11-06 the professor answered that the aspects talk to the use case, so they
belong there, built as decorators with one interface common to the use cases, without libraries.
`UseCaseAspect`, `LoggingAspect`, `AuthorizationAspect` and `SessionAspect` live in [src/application/aspects](src/application/aspects).
`LoggingAspect` writes a typed entry to the `Logger` port
([src/application/ports/logger.ts](src/application/ports/logger.ts)), and `NestLogger` in
[src/adapters/logging](src/adapters/logging) implements it and writes the text.
`AppModule` wraps `RegisterUseCase`, `LoginUseCase`, `AuthenticateTokenUseCase`, `GetCurrentUserUseCase`, `SyncProgressUseCase`, `GetProgressUseCase`,
`GetLevelsUseCase`, `UpdateLevelsUseCase`, `GetGlobalLeaderboardUseCase` and `GetLevelLeaderboardUseCase` in `LoggingAspect`,
each under the name of its input port, so a failed sign-in leaves a log entry (#170). For `UpdateLevelsUseCase`, `AuthorizationAspect` sits inside `SessionAspect`, which sits inside `LoggingAspect`, so a rejected level update leaves a log entry too (#180). It logs the use case name, the outcome and, for a failure, only its `kind`, so a
value that the client sent never reaches the log. For `GetLevels`, the aspect also writes one entry per stored level
row that breaks a rule, with its `gameId`, `levelId` and reason code, and no section, from `unavailableLevelEntries()`.
No use case imports the `Logger` port (rule `only-aspects-import-logger-port`, #219). A sign-up value that breaks
its rule, and a sign-up or sign-in field that is not a string, stop in `AuthDtoMapper`, before the use case, so the
aspect writes no entry for that request. A sign-in username that breaks its rule reaches `LoginUseCase`, so the aspect
writes its `failure` entry (#332). `LoggingAspect` reads the `Stopwatch` port before and after each call, and the one entry of the call carries
`elapsedMs`, the duration in milliseconds; `PerformanceStopwatch` in [src/adapters/clock](src/adapters/clock) reads the
monotonic clock of `performance`. No second aspect writes a timing entry (#181).

The session check is an aspect too (#331). `SessionAspect` implements `UseCase` over a request that holds the session
token, which may be absent, and the input as a `Result`. It checks the token first, through the `AuthenticateToken`
input port: no token gives `missing-token`, and a refused token gives `invalid-token`. Neither one looks at the input.
Then it returns a failed input as it is, or it builds the request of the use case and calls it. `AppModule` wraps
`GetCurrentUserUseCase`, `SyncProgressUseCase`, `GetProgressUseCase`, `UpdateLevelsUseCase`, `GetGlobalLeaderboardUseCase` and
`GetLevelLeaderboardUseCase` in it, inside `LoggingAspect`, and gives each chain a request builder: the first four set
the user of the session over the input, and the two leaderboards pass the input as it is. `GetLevels` needs no session.
`GetCurrentUserUseCase` serves `GET /v1/auth/me`: it gives the user that the session check found, so `AuthController`
decides no session failure (#471). So on these six use cases a call with a missing or refused token
writes a `failure` entry, and a call with a valid token and a refused input writes one `failure` entry with the kind
`invalid-input` and no value of the client.

## Getting Started

You need Node 26.13.1 (through [fnm](https://github.com/Schniz/fnm)), pnpm and, for database
work, Docker.

```bash
fnm use            # reads .node-version (Node 26.13.1)
pnpm install       # also installs the git hooks
pnpm start:dev     # http://localhost:3000/v1/health, docs at /docs, JSON at /docs-json
```

`.node-version` names the exact Node of the two CI jobs. `engines.node` of `package.json` accepts
`>=26.13.1 <27`, so a newer Node 26 also works. `engineStrict: true` in `pnpm-workspace.yaml` makes
`pnpm install` and every `pnpm` script stop on an older or another major version (#250):

```text
[ERR_PNPM_UNSUPPORTED_ENGINE] Unsupported environment (bad pnpm and/or Node.js version)

Your Node version is incompatible with "<repository path>".

Expected version: >=26.13.1 <27
Got: v26.7.0
```

The API reads `PORT` (default `3000`), `DATABASE_URL` and `JWT_SECRET` from the environment, and does not
start without the last two. `.env.example` lists them. Copy it to `.env`, set `JWT_SECRET` to a random
value of at least 32 characters, and load it before you start the API:

```bash
cp .env.example .env   # .gitignore keeps .env out of git
set -a && . ./.env && set +a
pnpm start:dev
```

The pool connects on the first query, so `/v1/health` answers without a running database.
Sign-up and sign-in (`POST /v1/auth/register`, `POST /v1/auth/login`) need the database and its migrations.
The health endpoint `GET /v1/health`, sign-up, sign-in and the level read `GET /v1/levels` need no
token. These routes need the header `Authorization: Bearer <accessToken>` from
`POST /v1/auth/login`: `GET /v1/auth/me`, the progress sync `POST /v1/progress` with its read
`GET /v1/progress/{gameId}`, the level update `PUT /v1/levels` and the leaderboard reads
`GET /v1/leaderboard/{gameId}` and `GET /v1/leaderboard/{gameId}/levels/{levelId}`. Without a valid
token they answer 401 with the `ErrorDto` body. `SessionAspect` checks the bearer token of their
use cases (#331), `GET /v1/auth/me` too (#471). `HttpErrorFilter` gives every
HTTP error the `ErrorDto` body.

`PUT /v1/levels` also needs an account in the list of level editors
([#145](https://github.com/Hexablock-Suite/hexablock-api/issues/145)). `LEVEL_EDITOR_IDS` holds
the user ids of those accounts, separated by commas; the API trims each entry and skips an empty
one. The list holds ids, not usernames, because another person can sign up a name first. To find
the id of an account, sign up and sign in, then call `GET /v1/auth/me` with its token: the answer gives
the `userId`, the same value as the `sub` claim of the token. Then restart the API with the id:

```bash
export LEVEL_EDITOR_IDS=0b6f6a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b,6f1c1d0e-2b7a-4c55-9a51-0d6c7a1e8f01
pnpm start:dev
```

An unset or empty `LEVEL_EDITOR_IDS` lets no account update the levels: every `PUT /v1/levels` whose
body passes the shape check gets 403 with the `ErrorDto` body; a malformed body gets 400 first (#180). An entry that is not a UUID stops the start, as a missing `JWT_SECRET`
does. The account that a deploy uses to send the levels must be in the list (see [docs/DEPLOY.md](docs/DEPLOY.md)).

Sign-up and sign-in have a rate limit for each client
([#170](https://github.com/Hexablock-Suite/hexablock-api/issues/170)). `AUTH_RATE_LIMIT` is the
number of requests that one IP address may send to `POST /v1/auth/register`, and the same number to
`POST /v1/auth/login`, in one minute. Unset or empty, it is `10`, the default decided on 2026-11-28.
`off` turns the limit off, as the tests and the provider composition of the contract job do; with
`NODE_ENV=production`, `off` stops the start, as the example `JWT_SECRET` does. Any other value that
is not a whole number of 1 or more stops the start. Each answer under the limit carries
`X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`. A request over the limit
answers 429 with the `ErrorDto` body and a `Retry-After` header. The count is in the memory of the
process, so it assumes one instance of the API: a second instance counts alone.

`TRUST_PROXY` holds the number of proxy hops in front of the API
([#264](https://github.com/Hexablock-Suite/hexablock-api/issues/264)). Unset or empty, the API trusts
no forwarded header and counts by the IP address of the connection, so behind a proxy every client
shares the address of the proxy. With a number, `configureHttpApp()` sets `trust proxy` of Express
to it, and the API counts by the address of `X-Forwarded-For` at that position from the right: with
`1`, the rightmost address. Any other value that is not a whole number of 1 or more stops the start.
Never use `true`: Express then takes the leftmost address, which a client can invent
([Express, behind proxies](https://expressjs.com/en/guide/behind-proxies.html)). A number higher than
the real number of hops also lets a client invent its address. The published service has three
hops, so `render.yaml` sets `TRUST_PROXY` to `3`, measured on 2026-12-09 and 2026-12-11
([#264](https://github.com/Hexablock-Suite/hexablock-api/issues/264)).

For database work, start the local Postgres from `compose.yaml` and point `DATABASE_URL` at it:

```bash
docker compose up -d --wait
export DATABASE_URL=postgres://hexablock:hexablock@localhost:5432/hexablock
pnpm db:generate   # writes a SQL migration into drizzle/ from src/adapters/persistence/schema.ts
pnpm db:migrate    # applies the drizzle/ migrations to DATABASE_URL
docker compose down
```

The migration `drizzle/0002_username_lower_unique.sql` adds a unique index on `lower(username)`
([#62](https://github.com/Hexablock-Suite/hexablock-api/issues/62)). It fails with `23505` on a
database that already holds two usernames that differ only in letter case, such as `ada` and `Ada`.
The failed migration keeps every row, and the migrator does not record it, so it can run again
later. Before you deploy it, run this query on the target database. An empty result means that the
migration can run:

```sql
SELECT lower(username), count(*) FROM users GROUP BY 1 HAVING count(*) > 1;
```

When the query returns a row, the team decides which account keeps the name. That is a product
decision, so no migration chooses the account or changes the rows
([#69](https://github.com/Hexablock-Suite/hexablock-api/issues/69)).

The migration `drizzle/0003_username_key.sql` replaces that index
([#73](https://github.com/Hexablock-Suite/hexablock-api/issues/73)). It adds the column
`username_key` with a plain unique index. The column holds `Username.key`: the name in lower case,
which the domain computes. The database applies no letter case rule of its own. The column is
`NOT NULL`, and the migration fills no value, so it fails on a database that already holds a user.
The migrator runs all pending migrations in one transaction, so a later migration cannot repair
that database. The repository has no down migrations.

A local compose database created before `0003` that holds a user reaches the current schema only through a reset; with no user, `pnpm db:migrate` applies `0003` as it is
([#172](https://github.com/Hexablock-Suite/hexablock-api/issues/172)). **The reset deletes every
row of the local database**: every user, every progress entry and every level. Run it from the
repository root:

```bash
docker compose down -v   # stops the postgres service and removes its volume postgres-data
docker compose up -d --wait
export DATABASE_URL=postgres://hexablock:hexablock@localhost:5432/hexablock
pnpm db:migrate          # applies every drizzle/ migration to the empty database
```

The reset is for a local database only. Never run it on the published database. The published
database holds users since 2026-12-09 (#312). It applied every migration of `drizzle/`, `0003`
included, before its first user signed up: `drizzle.__drizzle_migrations` holds the six rows of
`drizzle/` (read on 2026-12-10). The repository has no procedure for a migration that changes
the rows of a deployed database with users. Before such a migration runs there, the team writes
that procedure.

`src/adapters/persistence/schema.ts` declares four tables: `users` (API-FR-01), `progress`
(API-FR-02), `level_results` (the level results of a progress entry, DS-5) and `levels`
(API-FR-04).

### Deploy

[docs/DEPLOY.md](docs/DEPLOY.md) holds the deploy steps: how [`render.yaml`](render.yaml) publishes
the API on Render with a Neon database, the first publication, the later updates with the rule for
level versions, and the limits of the free service.

## Running Tests

```bash
pnpm test           # unit, integration and gate tests, then e2e tests
pnpm test:unit      # unit, integration and gate tests only
pnpm test:fast      # fast feedback: the unit and domain tests only, in seconds
pnpm test:e2e       # HTTP end-to-end tests only
pnpm verify         # lint, format:check, typecheck, test, arch, openapi:check, db:check (the CI gate)
pnpm openapi:check  # fails when openapi/openapi.json differs from the built app
pnpm openapi:export # rewrites openapi/openapi.json after an HTTP change
```

The tests follow section 3.6 of the course statement. A rule test enters through a use case, an
application service, an aspect, a domain service or the root of an aggregate. Endpoint tests call each
route with an HTTP client, filter a leaderboard by `gameId`, save and load the progress of each
variant, and hold the rules of the HTTP border. `test/integration/app-module.spec.ts` checks the
aspect chain that `AppModule` builds for the level update. No test connects to a database, not even
in memory: see [How the tests use doubles](#how-the-tests-use-doubles). There are no unit tests of
infrastructure, of adapters alone, of repositories alone or of value objects alone.

One run on 2026-12-12, with Node v26.13.1, gave three counts: `pnpm test:unit` passed 581 behavior
and gate cases in 25 files; `pnpm exec vitest run test/gates` passed 62 of them in 7 files, the gate
cases, which check texts and code, not behavior, so 519 cases check behavior; and `pnpm test:e2e`
passed 90 e2e cases in 11 files.

Name each test `should_<expected_result>_when_<condition>`. `pnpm lint` fails on any other name.

A use case test of `test/unit/application/` has three layers (API-NFR-01, #254). The test case
reads Given / When / Then in the words of the domain and names no test double. It calls the
Testing API of its use case in `test/support/testing-api/`, such as `LoginTestApi`: the `given…`
steps return the Testing API, the `when…` steps are `async`, call the use case and return
`Promise<this>`, and the `then…` steps assert. The Testing API builds the use case and holds its
test doubles as private fields, so a new collaborator of a use case changes only its Testing API.
Below it, the Object Mothers of `test/support/object-mother/`, such as `UserMother`, build
domain data with the public factories and know no double. Each `then…` step fails when no
`when…` step ran. `pnpm lint` fails on a test that asserts neither with `expect` nor through a
`then…` step (`vitest/expect-expect`), and on a `when…` step without `await`
(`typescript/no-floating-promises`). Every test file of `test/unit/application/` has this shape, the
tests of the aspects included, and so has the test of the domain
service `LevelValidators` in `test/domain/level/`: its `when…` steps are `async` too, although
`check()` is synchronous. So has the spec of the aggregate root `PlayerProgress` in
`test/domain/progress/` (`PlayerProgressTestApi`, #404): the Testing API builds the root and reads it
through its delivery, and it holds no double. The specs of the roots `LevelDefinition` and `User`
enter through `LevelDefinitionTestApi` and `UserTestApi` too (#503). The endpoint specs enter
through the Testing APIs of `test/support/testing-api/http/`: each one sends the requests to the
app, so an endpoint case names no route and no token. The body that a case expects stays in the case
when it is the contract that the case checks.

The review demo (#257) shows that the tests hold the behavior, not the shape of the code. Run it on a
scratch branch and never push that branch: a push starts CI and leaves a branch that nobody merges.
Make two changes, one at a time, undo each one before the next, and run
`pnpm test` after each:

1. A refactor that keeps the behavior. Add the `Clock` port to the constructor of `LoginUseCase`,
   inject `CLOCK` in the `LOGIN` factory of `AppModule`, and give `LoginTestApi` a `FixedClock`.
   `pnpm typecheck` passes and `pnpm test` stays green. Three files change only:
   `src/application/auth/login.use-case.ts`, `src/infrastructure/app.module.ts` and
   `test/support/testing-api/login.test-api.ts`. No test case changes, because only the Testing API
   builds the use case: without its `FixedClock`, `pnpm typecheck` fails on one line of `test/`,
   `test/support/testing-api/login.test-api.ts:259`. On 2026-12-12 both changes of the demo ran as
   written here.
2. A change of behavior. In `Standing.isBetterThan()` (`src/domain/progress/standing.ts`), compare
   the time before the moves. `pnpm test` fails on one named test, in the row of its table where
   fewer moves win over more time:
   `should_rank_more_stars_then_more_levels_then_fewer_moves_then_less_time_first_when_the_reader_gives_two_standings`
   of `test/unit/application/get-global-leaderboard.use-case.spec.ts`. The failure shows the expected
   and the received board.

After every HTTP change, run `pnpm openapi:export` and commit `openapi/openapi.json`. The client
generates its API types from it, and `pnpm openapi:check` fails when the file drifts.

Contract tests verify the client pact against a running API. The CI job `contract` runs them on
every pull request with the pact from the client `main` branch. They run against the provider
composition of [start-provider.js](scripts/contract/start-provider.js): `AppModule` on the doubles
of the stores, plus the state-change endpoint `POST /v1/_pact/provider-states`.
Before and after each interaction, the verifier posts the provider state of the interaction to
that endpoint (#151). Only this composition mounts the endpoint: the production `AppModule` and
`dist/main.js` never do, because the endpoint writes any data for anyone. So the command listens on
`127.0.0.1` only, and it pins an empty `LEVEL_EDITOR_IDS`, so a value of the shell never reaches it
(#239). `http://localhost:<PORT>` still reaches it: `localhost` resolves to `127.0.0.1`, and curl,
Node `fetch` and the Pact verifier try each address of the name. The `contract` job of hexablock-app
checks out this repository at `main`, starts the same command with `PORT=3001`, and verifies its
own pact against `http://localhost:3001` with the same state-change endpoint. That job needs only
`pnpm install` in that checkout and the `.env.example` of the command to start the composition, which
connects to no database.

```bash
PORT=3000 node --env-file=.env.example scripts/contract/start-provider.js &   # start the provider composition
pnpm contract:verify                          # pact from hexablock-app main, API at BACKEND_URL
PACT_FILE=test/fixtures/contract/provider-states.json pnpm contract:verify
```

`BACKEND_URL` defaults to `http://localhost:3000`. A missing pact fails the run.

The provider states of the client interactions (app #45 to #48, #480 and #485). Each param is optional. A
request takes a value of the setup through a provider-state expression, such as
`fromProviderState('Bearer ${accessToken}', …)`. The states of one interaction add up, and the
teardown after each interaction removes every row. A failed setup gets no teardown, so
`no account exists` removes every row too, also the rows of a state before it in the same
interaction: it goes first among the states of its interaction (#239). A state whose sign-in fails
answers 400 with the status of the sign-in, such as `the sign-in of ada answered 401, not 200.`.

| State                                                  | Params (default)                                                                                                       | Values                                                           | Client     |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------- |
| `no account exists`                                    | none                                                                                                                   | none                                                             | #45        |
| `an account exists`                                    | `username` (`ada`), `password` (`correct horse battery`)                                                               | `username`                                                       | #45        |
| `a signed-in account exists`                           | `username`, `password`                                                                                                 | `accessToken`, `userId`, `username`                              | #45 to #47 |
| `a level is stored`                                    | `gameId` (`hexa-fit` or `hexa-sort`; `hexa-fit`), `levelId` (`fit-01`)                                                 | `gameId`, `levelId`                                              | #46, #48   |
| `the signed-in account has progress on a stored level` | the params of the two states above; the result has 3 stars and 12 moves                                                | `accessToken`, `userId`, `username`, `gameId`, `levelId`         | #46        |
| `several accounts have results on a stored level`      | `gameId`, `levelId`; `ada`, `grace` and `linus` sync 10, 12 and 14 moves                                               | `accessToken` of `ada`, `gameId`, `levelId`                      | #47        |
| `several accounts have high scores in a game`          | `gameId` (`hexa-lines`); `ada`, `grace` and `linus` sync the scores 300, 200 and 100 and no level result               | `accessToken` of `ada`, `gameId`                                 | #480       |
| `a broken level is stored`                             | `gameId` (`hexa-fit` or `hexa-sort`; `hexa-fit`), `levelId` (`fit-01`); the row has a Fit section that breaks its rule | `gameId`, `levelId`, `reason` (`invalid-figure` for a Fit level) | #485       |

### How the tests use doubles

No test connects to a database, not even in memory (rule R-no-database-in-tests of
[AGENTS.md](AGENTS.md), [#498](https://github.com/Hexablock-Suite/hexablock-api/issues/498)). The use
case tests, the endpoint tests and the contract check run on doubles of the store ports.

**One line of statement §3.6 is not followed.** It asks for use case tests with real repositories,
«usando base de datos en memoria». In the class of 2026-11-28, later than the statement, the team
heard «van a tener prohibido conectarse a bases de datos», and that a test is a bad one when it
connects, «así sea una base de datos de prueba»: it couples itself to the infrastructure and gives no
fast feedback. Nobody named an in-memory database in that class, so the team decided that the sentence
covers it. The other two lines of §3.6, the endpoint tests and the save and read flow of each variant,
are followed.

Each double implements a port of `src/application/ports`. It keeps or reads rows through the row
mappers of `src/adapters/persistence`, so the tests run the mappers and no SQL:

| Port                 | Double                                                                      | What the double does not show                                                                                                                |
| -------------------- | --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `UserRepository`     | [InMemoryUserRepository](test/support/auth/fakes.ts)                        | The SQL lookup by the key of the name, and the unique index                                                                                  |
| `ProgressRepository` | [InMemoryProgressRepository](test/support/in-memory-progress-repository.ts) | The filters by `userId` and `gameId`, the delete and the insert of the level results, the transaction, the advisory lock and the foreign key |
| `LevelRepository`    | [InMemoryLevelRepository](test/support/in-memory-level-repository.ts)       | The order of the SQL, the write over a stored level, the advisory lock and the conversion of `jsonb`                                         |
| `GlobalBoardReader`  | [InMemoryLeaderboardReader](test/support/in-memory-leaderboard-reader.ts)   | The filter by `gameId` and the join that gives each row its username                                                                         |
| `LevelBoardReader`   | [InMemoryLeaderboardReader](test/support/in-memory-leaderboard-reader.ts)   | The filter by `gameId` and `levelId`, and the same join                                                                                      |

No double shows the migrations of `drizzle/` or the types that the Postgres driver gives back.
Decision 25 of [classes.md](docs/architecture/classes.md#decisions-to-check-with-the-team) lists by
name each guarantee with no test, and a person reviews each change of `src/adapters/persistence` and
`drizzle/`.

A use case test builds its doubles inside its Testing API.
[TestStores](test/support/http/test-stores.ts) builds them together for the endpoint tests and the
contract check. `pnpm lint` fails on an import of PGlite, `pg`, `postgres`, Drizzle, a Drizzle adapter
or the database module in `test/`.

### Source files with no unit test

On 2026-12-12, this command measured the coverage of `src/` by the unit tests alone, the 526 tests in
18 files of `test/unit/` and `test/domain/`:

```bash
pnpm exec vitest run --coverage --coverage.include='src/**/*.ts' --coverage.reportsDirectory=<scratch> test/unit test/domain
```

`<scratch>` is a directory for the report. The unit tests run 935 of the 1,628 statements of `src/`
(57.43%). Of the 147 files of `src/`, the unit tests run at least one statement of 83. They run none
of the 45 files below. Integration and endpoint tests are not part of this measure.

| Folder                        | Files                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src`                         | `main.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `src/adapters/clock`          | `performance-stopwatch.ts`, `system-clock.ts`                                                                                                                                                                                                                                                                                                                                                                                            |
| `src/adapters/crypto`         | `random-user-id-generator.ts`, `scrypt-password-hasher.ts`                                                                                                                                                                                                                                                                                                                                                                               |
| `src/adapters/http`           | `auth-dto.mapper.ts`, `auth.controller.ts`, `bearer-token.ts`, `credentials.dto.ts`, `current-user.dto.ts`, `health.controller.ts`, `health.response.ts`, `http-error.filter.ts`, `leaderboard-dto.mapper.ts`, `leaderboard.controller.ts`, `leaderboard.dto.ts`, `level-dto.mapper.ts`, `level.dto.ts`, `levels.controller.ts`, `login.dto.ts`, `progress.controller.ts`, `progress.dto.ts`, `token.dto.ts`, `unauthorized.response.ts` |
| `src/adapters/persistence`    | `drizzle-leaderboard-reader.ts`, `drizzle-level-repository.ts`, `drizzle-progress-repository.ts`, `drizzle-user-repository.ts`, `schema.ts`, `sql-state.ts`                                                                                                                                                                                                                                                                              |
| `src/application/ports`       | `clock.ts`, `global-board-reader.ts`, `level-board-reader.ts`, `level-repository.ts`, `logger.ts`, `password-hasher.ts`, `progress-repository.ts`, `stopwatch.ts`, `token-issuer.ts`, `user-id-generator.ts`, `user-repository.ts`                                                                                                                                                                                                       |
| `src/infrastructure`          | `app.module.ts`, `http-app.ts`                                                                                                                                                                                                                                                                                                                                                                                                           |
| `src/infrastructure/database` | `connection.ts`, `database.module.ts`                                                                                                                                                                                                                                                                                                                                                                                                    |

The other 19 files declare only types and interfaces, so they have no statement that a test can
run:

| Folder                     | Files                                                                      |
| -------------------------- | -------------------------------------------------------------------------- |
| `src/application`          | `use-case.ts`                                                              |
| `src/application/aspects`  | `protected-ports.ts`                                                       |
| `src/application/auth`     | `credentials.ts`, `session-token.ts`                                       |
| `src/application/levels`   | `invalid-levels.ts`, `listed-levels.ts`, `not-a-level-editor.ts`           |
| `src/application/ports`    | `leaderboard-entry.ts`                                                     |
| `src/application/progress` | `progress-problem.ts`, `progress-view.ts`                                  |
| `src/domain/level`         | `level-problem.ts`, `level-validator.ts`, `stored-level.ts`, `topology.ts` |
| `src/domain/progress`      | `played-level.ts`                                                          |
| `src/domain/shared`        | `bounds-receiver.ts`, `ordered.ts`, `value-receiver.ts`                    |
| `src/domain/user`          | `password-verifier.ts`                                                     |

### CI-only checks of the verify job

Two steps of the CI `verify` job run checks that a local `pnpm verify` does not run, because a local
run cannot repeat them the same way:

```bash
pnpm audit --prod --audit-level high   # audits the production dependencies against the npm registry
docker compose config -q               # validates compose.yaml without starting anything
```

The audit step reads the npm registry, so it lives only in the job: CI has the network access that a
local verify run does not assume. The compose step needs the Docker CLI with the compose plugin, not
a running daemon, so it also lives only in the job. Neither check is part of the `verify` script of
`package.json`, and rule R-verify-parity of [AGENTS.md](AGENTS.md) names both steps with their
reason.

### Secret scan of the history

The CI job `secrets` checks for secrets
([#468](https://github.com/Hexablock-Suite/hexablock-api/issues/468)). On every pull request and
every push to `main`, it checks out the whole history (`fetch-depth: 0`), downloads the release
8.30.1 of [gitleaks](https://github.com/gitleaks/gitleaks), checks the SHA-256 that
`.github/workflows/ci.yml` pins, and scans every commit behind `HEAD`, not only the last one. The
repository is private, so the scan finds a secret before anyone outside the team sees it. gitleaks
is no package of `package.json`, so the scan lives only in CI (rule R-verify-parity). The job is
not a required check of `main` yet: the repository owner adds it to the ruleset
`main-delivery-gate`. With that
release on your `PATH`, this command repeats it:

```bash
gitleaks git --redact --no-banner --exit-code 1 --log-opts=HEAD .
```

When the job finds a secret:

1. Rotate the secret first: revoke it where it was issued and give the service a new value. The
   secret is in the history from its first push, so a removal alone does not make it safe.
2. Then remove it from the branch, and keep the new value out of git.
3. A rotated secret that already reached `main` stays in its history. Add its fingerprint to
   [`.gitleaksignore`](.gitleaksignore), with a `#` line above it that says when the team
   rotated it. A reviewer checks each new line of that file in its pull request, because a pull
   request can change the file that its own scan reads.

[`.gitleaksignore`](.gitleaksignore) also holds each finding that is no secret, such as the
placeholder token of the NestJS template badge, with its reason above it. A fingerprint reads
`commit:file:rule:line`, and `--report-format json` gives it in the field `Fingerprint`.

## AI Usage Documentation

The team used two AI tools. Claude Code, with the models Claude Opus 5.5, Claude Sonnet 5.5 and Claude Fable 5.2, wrote most logged tasks: the tests first and then the code, the architecture documents, the class views and the flows, and the requirement and decision records. OpenCode, with the model GLM-5.3-Flash, wrote 35 logged tasks between 2026-11-21 and 2026-12-09, tests first. [AI_USAGE.md](AI_USAGE.md) describes how the work was done and gives one entry per significant use of AI, a theme or a feature, with its pull requests, its prompt, its lessons and what the team changed. The detail rows, one per task, live in [docs/ai-usage-log.md](docs/ai-usage-log.md), newest first.

## Contributing

Read [AGENTS.md](AGENTS.md) first: it lists every rule and the gate that enforces it.

1. Branch from `main`.
2. Write Conventional Commits in English. The commit-msg hook and the CI `verify` job run
   commitlint.
3. Never bypass a git hook. CI repeats every hook check.
4. Run `pnpm verify` before you push. CI runs the same command in the `verify` job.
5. Add your row at the top of [docs/ai-usage-log.md](docs/ai-usage-log.md), add your pull request to
   its entry in [AI_USAGE.md](AI_USAGE.md), and update the docs that your change touches.
6. Open a pull request against `main` with the template. Merge it with a merge commit, only when
   the `verify` and `contract` jobs are green.

At the end of each sprint, the team tags `v0.N.0` and moves the `[Unreleased]` entries of
[CHANGELOG.md](CHANGELOG.md) into the version section (rule R-sprint-release).

## License

The code is under the [MIT License](LICENSE). The copyright holder is HexaBlock Suite contributors, as
`LICENSE` says: `Copyright (c) 2026 HexaBlock Suite contributors` (decided by Oscar on 2026-11-28,
[#26](https://github.com/Hexablock-Suite/hexablock-api/issues/26)).
