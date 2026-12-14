# Design patterns and aspects

This page lists every class of each design pattern of the API, the quality that the pattern protects and the class view that draws it. It also gives the detail of the aspects. The README shows [one code fragment per pattern](../../README.md#design-patterns).

## Patterns

| Pattern        | Quality that it protects                                       | Class view                                                           |
| -------------- | -------------------------------------------------------------- | -------------------------------------------------------------------- |
| Strategy       | Extensibility: a new topology adds one class.                  | [View 1.2](classes.md#view-12-the-level-schema)                      |
| Factory Method | Extensibility: a new variant adds one creator and one section. | [View 1.2](classes.md#view-12-the-level-schema)                      |
| Decorator      | Separation: no cross-cutting code inside a use case.           | [View 2.1](classes.md#view-21-the-use-case-contract-and-its-aspects) |
| Adapter        | Replaceability: a new database engine or driver.               | [Part 3](classes.md#part-3-adapters-and-drivers)                     |
| Singleton      | Consistency: one shared instance of each adapter.              | [View 3.4](classes.md#view-34-wiring)                                |

### Strategy

- **Interface:** [`Topology`](../../src/domain/level/topology.ts) holds, turns and moves a cell.
- **Strategies:** [`HexTopology`](../../src/domain/level/hex-topology.ts), [`SquareTopology`](../../src/domain/level/square-topology.ts) and [`TriangleTopology`](../../src/domain/level/triangle-topology.ts).
- **Selection:** [`Topologies`](../../src/domain/level/topologies.ts) finds one by the `topology` of the level.
- **Client:** [`FitPiece`](../../src/domain/level/fit/fit-piece.ts) computes the cells that a piece covers, and it names no concrete topology.

### Factory Method

- **Creator:** [`LevelValidator`](../../src/domain/level/level-validator.ts) declares `sectionOf()`.
- **Concrete creators:** [`FitLevelValidator`](../../src/domain/level/fit/fit-level-validator.ts) and [`SortLevelValidator`](../../src/domain/level/sort/sort-level-validator.ts).
- **Product:** [`LevelSection`](../../src/domain/level/level-section.ts). Each section checks its own shape and its own rules.
- **Selection:** [`LevelValidators`](../../src/domain/level/level-validators.ts) finds one creator by `gameId`. A game with no creator gives `game-without-levels`.

A validator creates one product, the section of a variant. An Abstract Factory creates a family of products: hexablock-app has one per variant, and the API has no family to create.

### Decorator

- **Component:** [`UseCase`](../../src/application/use-case.ts), the interface that every input port binds.
- **Abstract decorator:** [`UseCaseAspect`](../../src/application/aspects/use-case-aspect.ts) keeps the inner use case.
- **Concrete decorators:** [`LoggingAspect`](../../src/application/aspects/logging-aspect.ts) and [`AuthorizationAspect`](../../src/application/aspects/authorization-aspect.ts).
- **A special case:** [`SessionAspect`](../../src/application/aspects/session-aspect.ts) also wraps a `UseCase`, but it changes the type of the request. It implements `UseCase` itself and does not extend `UseCaseAspect`.

### Adapter

Each output port of [`src/application/ports`](../../src/application/ports) has an adapter in layer 3. A new database engine or driver adds adapters, and the use cases do not change.

| Port                                    | Adapter                                                                                      |
| --------------------------------------- | -------------------------------------------------------------------------------------------- |
| `UserRepository`                        | [`DrizzleUserRepository`](../../src/adapters/persistence/drizzle-user-repository.ts)         |
| `ProgressRepository`                    | [`DrizzleProgressRepository`](../../src/adapters/persistence/drizzle-progress-repository.ts) |
| `LevelRepository`                       | [`DrizzleLevelRepository`](../../src/adapters/persistence/drizzle-level-repository.ts)       |
| `GlobalBoardReader`, `LevelBoardReader` | [`DrizzleLeaderboardReader`](../../src/adapters/persistence/drizzle-leaderboard-reader.ts)   |
| `Clock`                                 | [`SystemClock`](../../src/adapters/clock/system-clock.ts)                                    |
| `Stopwatch`                             | [`PerformanceStopwatch`](../../src/adapters/clock/performance-stopwatch.ts)                  |
| `PasswordHasher`                        | [`ScryptPasswordHasher`](../../src/adapters/crypto/scrypt-password-hasher.ts)                |
| `UserIdGenerator`                       | [`RandomUserIdGenerator`](../../src/adapters/crypto/random-user-id-generator.ts)             |
| `TokenIssuer`                           | [`JwtTokenIssuer`](../../src/adapters/jwt/jwt-token-issuer.ts)                               |
| `Logger`                                | [`NestLogger`](../../src/adapters/logging/nest-logger.ts)                                    |

### Singleton

Nest creates one instance of each provider of [`AppModule`](../../src/infrastructure/app.module.ts) and injects it in every class that asks for it. No class holds a static instance, so a test gives a double in its place.

## Generic types outside the levels

- [`Result<T, E>`](../../src/domain/shared/result.ts) carries an expected failure as a value and not as an exception. Every use case returns one, so `LoggingAspect` can read the outcome.
- [`Range<T extends Ordered<T>>`](../../src/domain/shared/range.ts) is a closed interval. The length limits of a username (3 to 32) and of a password (8 to 128) are `Range<CharacterCount>` values. `CharacterCount` counts code points, so a simple emoji is one character. The same ranges give the limits to the HTTP error messages.

## The aspects in detail

An aspect talks only to the use case that it wraps, so the aspects live in the application layer, in [`src/application/aspects`](../../src/application/aspects). They are plain classes and not Nest interceptors, because `src/application` imports no package. `AppModule` builds each chain, from the outside in:

| Use cases                                                 | Chain                                                   |
| --------------------------------------------------------- | ------------------------------------------------------- |
| `RegisterUser`, `Login`, `AuthenticateToken`, `GetLevels` | `LoggingAspect`                                         |
| `GetCurrentUser`, `SyncProgress`, `GetProgress`           | `LoggingAspect`, `SessionAspect`                        |
| `GetGlobalLeaderboard`, `GetLevelLeaderboard`             | `LoggingAspect`, `SessionAspect`                        |
| `UpdateLevels`                                            | `LoggingAspect`, `SessionAspect`, `AuthorizationAspect` |

### LoggingAspect

- It writes one typed entry per call to the [`Logger`](../../src/application/ports/logger.ts) port. `NestLogger` writes the text.
- The entry holds the name of the use case, the outcome and `elapsedMs`, the duration in milliseconds from the [`Stopwatch`](../../src/application/ports/stopwatch.ts) port.
- A failure adds only its `kind`, and the user id of a rejected level editor. No other value of the client reaches the log.
- A thrown error adds its name, its code and its stack frames, and never its message. The aspect throws it again.
- `GetLevels` also writes one entry per stored level that breaks a rule, with its `gameId`, its `levelId` and the reason.
- A logger that throws does not change the answer of the use case.

A sign-up value that breaks its rule stops in `AuthDtoMapper`, before the use case, so that request leaves no entry.

### SessionAspect

1. With no token, it gives `missing-token`. With a token that `AuthenticateToken` refuses, it gives `invalid-token`. It does not look at the input in these two cases.
2. With a valid token and an input that the mapper refused, it gives `invalid-input`.
3. With a valid token and a valid input, it builds the request of the use case and calls it.

A request builder sets the user of the session over the input, so a `userId` in the body has no effect. The two leaderboards name no user, and they receive the input as it is.

### AuthorizationAspect

It compares the user of the request with the list of level editors, and it gives `not-a-level-editor` for any other account. The list comes from `LEVEL_EDITOR_IDS` ([DEVELOPMENT.md](../DEVELOPMENT.md#level-editors)).

`pnpm arch` lets only `src/application/aspects` import the `Logger` port, with the rule `only-aspects-import-logger-port`. [EXTENSIBILITY.md](../EXTENSIBILITY.md#an-aspect) gives the steps to add an aspect.
