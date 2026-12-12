# Extending the API

This guide lists, for each extension axis of the [extensibility diagram](architecture/extensibility.md), the class that you add and the file that registers it. The diagram shows what each axis leaves unchanged. This guide does not repeat the views: read [view 1](architecture/extensibility.md#view-1-the-core-and-its-extension-axes) for every axis, [view 2](architecture/extensibility.md#view-2-a-new-variant) for a new variant, and the [scenarios](architecture/extensibility.md#scenarios) for a new database engine, a second protocol and another web framework. The table [Extension points](architecture/extensibility.md#extension-points) lists what each axis does not change.

One file registers almost every extension: [`src/infrastructure/app.module.ts`](../src/infrastructure/app.module.ts), the composition root. It binds each port to its adapter, fills `LevelValidators` and `Topologies` in `levelValidators()`, and lists the HTTP controllers.

Before you add a class, read the layer rules in [`AGENTS.md`](../AGENTS.md) and the section [Domain design rules](architecture/classes.md#domain-design-rules) of the class diagram. `pnpm verify` runs the gates that check them.

## A variant with level files

The example of the statement is a fifth variant, Fill (§3.1). `FillSection` and `FillLevelValidator` are placeholders: no code holds them.

A variant with level files adds two domain classes (its section and its validator), one entry in `levelValidators()` of `src/infrastructure/app.module.ts` and one section DTO in `src/adapters/http/level.dto.ts`. The section DTO is a change of the HTTP adapter. The use cases, the aggregate and the ports do not change.

- **Add:** a section type in its own folder of `src/domain/level/`, as [`FitSection`](../src/domain/level/fit/fit-section.ts) and [`SortSection`](../src/domain/level/sort/sort-section.ts). It checks its own shape and holds its own rules. A datum can break its rules, so its factory returns a `Result`. A value object of the section that no datum can fail returns the value itself (rule «One failure mechanism» of the [Domain design rules](architecture/classes.md#domain-design-rules), decided on [#139](https://github.com/Hexablock-Suite/hexablock-api/issues/139)).
- **Add:** a class that implements [`LevelValidator<TSection>`](../src/domain/level/level-validator.ts), as [`SortLevelValidator`](../src/domain/level/sort/sort-level-validator.ts). It only picks the section type of its game and holds no rule.
- **Register:** one `[GameId, validator]` entry in `levelValidators()` of [`app.module.ts`](../src/infrastructure/app.module.ts). [`LevelValidators.of()`](../src/domain/level/level-validators.ts) throws a `RangeError` when two entries name one `gameId`.
- **Document the HTTP schema:** `LevelDto.section` in [`level.dto.ts`](../src/adapters/http/level.dto.ts) is a `oneOf` of `FitSectionDto` and `SortSectionDto`. Add a section DTO there and add it to that `oneOf` and to `@ApiExtraModels`, so that the OpenAPI schema describes the new section, then run `pnpm openapi:export`. `LevelDtoMapper` keeps each section as it arrives, so it does not change.
- **Test:** as [`level-validators-check.spec.ts`](../test/domain/level/level-validators-check.spec.ts) and [`level-validators.spec.ts`](../test/domain/level/level-validators.spec.ts) do: the rules of the section enter through `LevelValidators.check()`, with the validators that `levelValidators()` of `test/support/level-format.ts` registers as the composition root does (#255).
- **Add a code for a rule of its own:** a section rule that no code of [`LevelProblem`](../src/domain/level/level-problem.ts) names needs a new code. `LevelProblem` is a closed union of the domain. Add the literal to the union in [`level-problem.ts`](../src/domain/level/level-problem.ts), with a comment that names its rule. Then give it its entry in the `PUBLISHED_CODES` record of [`levels.controller.ts`](../src/adapters/http/levels.controller.ts): `true` for a code that a client sees, placed among the client codes in the order of the 400 answer of `PUT /v1/levels`, and `false` for a part code. The record has the type `Record<LevelProblem, boolean>`, so `pnpm typecheck` fails until the new code has its entry, and the code fragment of the 400 description derives from it (#470). Still edit the section «Level problems» of [`docs/level-format.md`](level-format.md) and, for a client code, run `pnpm openapi:export`, which writes the 400 description into `openapi/openapi.json`.

## A variant with no level files

A variant with no level files, as Lines and Merge, adds nothing. `GameId` is an open value object, and every use case takes `gameId` as a parameter. `LevelValidators.check()` gives `game-without-levels` for a game with no entry (API-FR-04).

## A topology

- **Add:** a class that implements [`Topology`](../src/domain/level/topology.ts), as [`HexTopology`](../src/domain/level/hex-topology.ts), [`SquareTopology`](../src/domain/level/square-topology.ts) and [`TriangleTopology`](../src/domain/level/triangle-topology.ts) do. It says which coordinates are its cells (`holds()`), how a rotation turns a cell (`turn()`) and how the offset of a placement moves a cell (`move()`).
- **Register:** one `[TopologyId, topology]` entry in the `Topologies.of()` list inside `levelValidators()` of [`app.module.ts`](../src/infrastructure/app.module.ts). [`Topologies.of()`](../src/domain/level/topologies.ts) throws a `RangeError` when two entries name one topology. A level whose `topology` has no entry gives `unknown-topology`.
- **Test:** through `LevelValidators.check()`, as [`level-validators-check.spec.ts`](../test/domain/level/level-validators-check.spec.ts) does for `HexTopology`, `SquareTopology` and `TriangleTopology`: a Fit level of one piece of one cell passes A5 only when the topology takes the cell to the cell of the figure (#255).

## A board size or a piece shape

A board size and a piece shape are data of a level file, so they need no class: the `radius` of a Sort level and the `figure` and the `pieces` of a Fit level are fields that [`level-format.md`](level-format.md) describes in «The Sort section» and «The Fit section», and a new value goes in the body of `PUT /v1/levels`. A change of a stored level raises its `version` (DS-11).

## A field of a level section

A new field of an existing section, such as a time limit of the Fit section, is data of the level format and a part of the section type. Three places write the fields of a section by hand: the table of the section, the section type and the section DTO. No test reads the three together.

- **Document:** the table of the section in [`level-format.md`](level-format.md), «The Fit section» or «The Sort section», and the complete example of the game at the end of that page. The complete examples are the fixtures of the level tests: [`levelExample()`](../test/support/level-format.ts) of `test/support/level-format.ts` reads them, so a change of an example reaches the domain cases.
- **Read:** the section type, [`FitSection`](../src/domain/level/fit/fit-section.ts) or [`SortSection`](../src/domain/level/sort/sort-section.ts). Its `of()` reads the fields with `readFields()` of [`parts.ts`](../src/domain/level/parts.ts), which rejects a field that has no reader. `deliverTo()` and `equals()` name each field too: `deliverTo()` gives the section to the store and to the answer of `GET /v1/levels`, and `equals()` lets the version rule of S3-10 see a changed field. A value that a datum can break returns a `Result`, and a rule of its own needs a code of `LevelProblem`, as the last item of «A variant with level files» says.
- **Document the HTTP schema:** the section DTO, `FitSectionDto` or `SortSectionDto` in [`level.dto.ts`](../src/adapters/http/level.dto.ts). The API checks no body against its DTOs, as the comment at the top of that file says: the section type reads the section. So no check fails when the DTO misses the field, and the DTO only gives the OpenAPI schema that the client generates its types from. Then run `pnpm openapi:export` and commit `openapi/openapi.json`.
- **Raise the version:** a changed level reaches the players only with a higher `version` (the row `version` of «One level» in [`level-format.md`](level-format.md), DS-11).
- **Test:** a rule of the new field enters through `LevelValidators.check()`, as [`level-validators-check.spec.ts`](../test/domain/level/level-validators-check.spec.ts) does.

## A scoring policy

A scoring policy is code, and it edits existing classes. It adds no class and no setting, so it does not stay in new classes or in configuration. Two classes of `src/domain/progress/` hold the orders:

- **`LevelResult.isBetterThan()`** in [`level-result.ts`](../src/domain/progress/level-result.ts) orders two results of one level: more stars, then fewer moves, then less time. It decides which result of a level stays in [`PlayerProgress`](../src/domain/progress/player-progress.ts) (`PRG-10`, `PRG-11` and `PRG-12`) and how the board of a level ranks its rows (`LDB-06`, `LDB-07` and `LDB-08`).
- **`Standing.isBetterThan()`** in [`standing.ts`](../src/domain/progress/standing.ts) orders two standings of the global board of Fit and Sort: more stars, then more levels completed, then fewer moves, then less time (`LDB-02` to `LDB-05`). [`Score.isBetterThan()`](../src/domain/progress/score.ts) orders the high scores of Lines and Merge (`LDB-01`).

[`RankedBoard`](../src/domain/progress/ranked-board.ts) calls these methods, and the use cases of the boards call `RankedBoard.of()`. The readers of `src/adapters/persistence/` keep no order. So a change of a policy edits only the domain and what describes it:

- **Edit:** the `isBetterThan()` of the class that holds the order.
- **Edit the rows:** the rows of «Business rules» in [`classes.md`](architecture/classes.md#business-rules) that the list above names. Their `Changes` column says «rarely» for each of them. Also edit the requirement that they cite, DS-4 or S3-03 in [`REQUIREMENTS.md`](REQUIREMENTS.md), and the canonical file of hexablock-app with it (rule R-requirements of [`AGENTS.md`](../AGENTS.md)).
- **Edit the texts that say the order:** the description of `SyncProgressDto.results` in [`progress.dto.ts`](../src/adapters/http/progress.dto.ts), the descriptions of `GlobalLeaderboardDto.standings` and `LevelLeaderboardDto.entries` in [`leaderboard.dto.ts`](../src/adapters/http/leaderboard.dto.ts), the comment of `LevelResult.isBetterThan()` in [`level-result.ts`](../src/domain/progress/level-result.ts), and the comment of `Standing.isBetterThan()` in [`standing.ts`](../src/domain/progress/standing.ts). Each one says the order in English, and no test reads it. Then run `pnpm openapi:export` and commit `openapi/openapi.json`, which holds the three descriptions: `pnpm openapi:check` fails while it is stale.
- **Test:** the cases that those rows name, in [`player-progress.spec.ts`](../test/domain/progress/player-progress.spec.ts), [`sync-progress.use-case.spec.ts`](../test/unit/application/sync-progress.use-case.spec.ts), [`get-global-leaderboard.use-case.spec.ts`](../test/unit/application/get-global-leaderboard.use-case.spec.ts) and [`get-level-leaderboard.use-case.spec.ts`](../test/unit/application/get-level-leaderboard.use-case.spec.ts). A rule case enters through a use case or an aggregate root, not through the value object alone (rule R-test-levels).

The team chose to write this text and no code. The other option is a policy object that both orders take, so that a new policy adds one class. It changes two domain classes, the use cases of the boards and their cases, and it adds an abstraction with one implementation.

## A problem kind of a use case

A use case answers an expected failure with a `kind`, and the HTTP adapter turns each kind into a status and a text. A new kind edits more than the use case. Each `switch (problem.kind)` has no `default` branch, so a new kind in the type of a use case makes `pnpm typecheck` name each switch that misses it. A switch that holds one case needs the new case too.

- **Add:** the kind to the error type of the use case, as `unknown-level` is a member of `ProgressProblem` in [`progress-problem.ts`](../src/application/progress/progress-problem.ts) and the one kind of `UnknownLevel` in [`get-level-leaderboard.use-case.ts`](../src/application/leaderboard/get-level-leaderboard.use-case.ts), and the use case that returns it. `LoggingAspect` logs the `kind` of any failure as it is, so it does not change.
- **Answer:** the status and the text of the kind, in the functions of `src/adapters/http/` that read the type of that use case:
  - Sync and read of a progress: `httpErrorOf()` of [`progress.controller.ts`](../src/adapters/http/progress.controller.ts) and `ProgressDtoMapper.toProblemDetails()` of [`progress-dto.mapper.ts`](../src/adapters/http/progress-dto.mapper.ts).
  - Board of a level: `httpErrorOf()` of [`leaderboard.controller.ts`](../src/adapters/http/leaderboard.controller.ts) and `LeaderboardDtoMapper.toProblemDetails()` of [`leaderboard-dto.mapper.ts`](../src/adapters/http/leaderboard-dto.mapper.ts).
  - Update of the levels: `updateErrorOf()` of [`levels.controller.ts`](../src/adapters/http/levels.controller.ts).
  - Sign-up and sign-in: `signUpErrorOf()` and `signInErrorOf()` of [`auth.controller.ts`](../src/adapters/http/auth.controller.ts).
  - A kind of `SessionAspect`: `httpErrorOfSessionFailure()` and `SESSION_FAILURE_KINDS` of [`session-failure.ts`](../src/adapters/http/session-failure.ts).
- **Document:** when the kind adds a status to a route, its `@ApiBadRequestResponse` or `@ApiNotFoundResponse` description in the controller, then `pnpm openapi:export`.
- **Test:** the kind through the use case, and the answer through an endpoint test, as [`levels.e2e-spec.ts`](../test/levels.e2e-spec.ts) does.

The kind `unknown-level` answers 400 in the sync and 404 in the board of a level, on purpose. In the sync, the `levelId` is a field of the body, and the body breaks a rule of its level (DS-6, built on [#135](https://github.com/Hexablock-Suite/hexablock-api/issues/135)). In the board, the `levelId` is part of the path, and the resource that the route names does not exist (API-FR-03, decided on [#134](https://github.com/Hexablock-Suite/hexablock-api/issues/134) and built on [#146](https://github.com/Hexablock-Suite/hexablock-api/issues/146)). Keep the two answers apart when you add a kind.

A problem of a level file is another case: it adds a code to `LevelProblem`, as the last item of «A variant with level files» says.

## A database engine

The scenario [Database engine](architecture/extensibility.md#database-engine) names MongoDB (§8). The `Mongo` classes are placeholders: no code holds them.

- **Add:** one class per output port in `src/adapters/persistence/`, as the Drizzle adapters do: [`UserRepository`](../src/application/ports/user-repository.ts) ([`DrizzleUserRepository`](../src/adapters/persistence/drizzle-user-repository.ts)), [`ProgressRepository`](../src/application/ports/progress-repository.ts) ([`DrizzleProgressRepository`](../src/adapters/persistence/drizzle-progress-repository.ts)), [`LevelRepository`](../src/application/ports/level-repository.ts) ([`DrizzleLevelRepository`](../src/adapters/persistence/drizzle-level-repository.ts)), and [`GlobalBoardReader`](../src/application/ports/global-board-reader.ts) with [`LevelBoardReader`](../src/application/ports/level-board-reader.ts), which one class may implement together, as [`DrizzleLeaderboardReader`](../src/adapters/persistence/drizzle-leaderboard-reader.ts) does. These classes never import `@nestjs/*` or `src/infrastructure` (rules R-persistence-no-nest and R-adapters-no-infrastructure). The level adapter takes `LevelValidators` to restore each stored level, as `DrizzleLevelRepository` does.
- **Register:** the connection in [`database.module.ts`](../src/infrastructure/database/database.module.ts), which provides `DATABASE` from [`connection.ts`](../src/infrastructure/database/connection.ts). Then the `useFactory` of `USER_REPOSITORY`, `PROGRESS_REPOSITORY` and `LEVEL_REPOSITORY`, and the provider of `DrizzleLeaderboardReader`, in [`app.module.ts`](../src/infrastructure/app.module.ts). `GLOBAL_BOARD_READER` and `LEVEL_BOARD_READER` are aliases of that provider, so both follow it.
- **Allow:** the new driver in the rule `persistence-adapters-import-only-drizzle` of [`.dependency-cruiser.cjs`](../.dependency-cruiser.cjs). The rule rejects the import of any other package in `src/adapters/persistence/`, `@nestjs/*` aside, which another rule rejects. Change rule R-persistence-adapters-only-drizzle of [`AGENTS.md`](../AGENTS.md) with it.
- **Test:** the new adapters get no integration test, because no test connects to a database (rule R-no-database-in-tests of [`AGENTS.md`](../AGENTS.md), [#498](https://github.com/Hexablock-Suite/hexablock-api/issues/498)). Add the driver and the adapters to the list `NO_DATABASE_IMPORT` of [`vite.config.ts`](../vite.config.ts). The use case and endpoint tests stay on the doubles of `test/support/`, and a person reviews the queries of the new adapters.

In the plate `DATABASE ENGINE · ADAPTER`, the ports keep `«interface»` `«port»`. `«port»` marks a layer, not a role of the pattern (decided on [#139](https://github.com/Hexablock-Suite/hexablock-api/issues/139), «How to read it» of the [class diagram](architecture/classes.md#how-to-read-it)).

## A driver

View 1 draws five of the six driver ports. The sixth, `UserIdGenerator`, has no box there: the [layer view](architecture/layers.md) draws it, and the table [Extension points](architecture/extensibility.md#extension-points) lists it. Each of the six has one adapter in a folder of `src/adapters/` named for the library that it adapts (#212, option C):

| Port                                                               | Adapter                                                                       | Binding             |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------- | ------------------- |
| [`Clock`](../src/application/ports/clock.ts)                       | [`SystemClock`](../src/adapters/clock/system-clock.ts)                        | `CLOCK`             |
| [`Logger`](../src/application/ports/logger.ts)                     | [`NestLogger`](../src/adapters/logging/nest-logger.ts)                        | `LOGGER`            |
| [`Stopwatch`](../src/application/ports/stopwatch.ts)               | [`PerformanceStopwatch`](../src/adapters/clock/performance-stopwatch.ts)      | `STOPWATCH`         |
| [`PasswordHasher`](../src/application/ports/password-hasher.ts)    | [`ScryptPasswordHasher`](../src/adapters/crypto/scrypt-password-hasher.ts)    | `PASSWORD_HASHER`   |
| [`TokenIssuer`](../src/application/ports/token-issuer.ts)          | [`JwtTokenIssuer`](../src/adapters/jwt/jwt-token-issuer.ts)                   | `TOKEN_ISSUER`      |
| [`UserIdGenerator`](../src/application/ports/user-id-generator.ts) | [`RandomUserIdGenerator`](../src/adapters/crypto/random-user-id-generator.ts) | `USER_ID_GENERATOR` |

- **Add:** a class in `src/adapters/<library>/` that implements the port, and a rule in [`.dependency-cruiser.cjs`](../.dependency-cruiser.cjs) for that folder before it imports its library (rule R-other-adapters-no-package of [`AGENTS.md`](../AGENTS.md)).
- **Register:** change the provider of its binding in [`app.module.ts`](../src/infrastructure/app.module.ts) to the new class.
- **Test:** a new clock or stopwatch needs no test of its own: the use case and aspect tests use `FixedClock` and `FakeStopwatch`. The other adapters have no unit test of their own since [#335](https://github.com/Hexablock-Suite/hexablock-api/issues/335): the use case, integration and endpoint tests run them.

In the plate `DRIVERS · ADAPTER`, the ports keep `«interface»` `«port»`, as in the database engine plate.

## An aspect

- **Add:** a subclass of [`UseCaseAspect`](../src/application/aspects/use-case-aspect.ts) in `src/application/aspects/`, as [`LoggingAspect`](../src/application/aspects/logging-aspect.ts). It overrides `execute()` and adds its concern around `super.execute()`. An aspect that changes the request type implements `UseCase` itself, as [`SessionAspect`](../src/application/aspects/session-aspect.ts) does. It is a plain class, not a Nest interceptor (rule R-application-pure). The code has three aspects: `LoggingAspect`, [`AuthorizationAspect`](../src/application/aspects/authorization-aspect.ts), which lets only a level editor reach `UpdateLevels` (#180), and `SessionAspect`, which checks the session token before a protected use case (#331).
- **Register:** wrap the use case in its provider in [`app.module.ts`](../src/infrastructure/app.module.ts), as `LoggingAspect` wraps the ten use cases `RegisterUseCase`, `LoginUseCase`, `AuthenticateTokenUseCase`, `GetCurrentUserUseCase`, `SyncProgressUseCase`, `GetProgressUseCase`, `GetLevelsUseCase`, `UpdateLevelsUseCase`, `GetGlobalLeaderboardUseCase` and `GetLevelLeaderboardUseCase`. `GET_CURRENT_USER`, `SYNC_PROGRESS`, `GET_PROGRESS`, `UPDATE_LEVELS`, `GET_GLOBAL_LEADERBOARD` and `GET_LEVEL_LEADERBOARD` put `SessionAspect` inside `LoggingAspect`, with a request builder, and `UPDATE_LEVELS` puts `AuthorizationAspect` inside `SessionAspect`, so the log sees each rejected attempt. A new protected use case adds its port type to [`protected-ports.ts`](../src/application/aspects/protected-ports.ts). The use case does not change.
- **Test:** as [`logging-aspect.spec.ts`](../test/unit/application/logging-aspect.spec.ts) does: wrap a fake use case and check that the response does not change. [`session-aspect.spec.ts`](../test/unit/application/session-aspect.spec.ts) runs `SessionAspect` around the real use cases.

## An HTTP controller

- **Add:** a controller in `src/adapters/http/` that injects the input ports it calls, as [`LevelsController`](../src/adapters/http/levels.controller.ts) injects `GET_LEVELS` and `UPDATE_LEVELS`. A DTO mapper holds the translation, so the controller holds none (see [`src/adapters/http/README.md`](../src/adapters/http/README.md)).
- **Register:** add the class to `controllers` in [`app.module.ts`](../src/infrastructure/app.module.ts). Then run `pnpm openapi:export` and commit `openapi/openapi.json`.
- **Test:** an e2e test that starts the app with `createTestApp()` of [`test-app.ts`](../test/support/http/test-app.ts), as [`levels.e2e-spec.ts`](../test/levels.e2e-spec.ts) does.
