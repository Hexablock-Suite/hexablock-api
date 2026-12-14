# Testing

This guide explains the shape of the tests, the doubles that replace the database, the contract tests and the checks that only CI runs. [Running Tests](../README.md#running-tests) gives the commands and the kinds of test.

## Shape of a test

Each test has the name `should_<expected_result>_when_<condition>`, and `pnpm lint` fails on any other name. A rule test enters through a use case, an aspect, a domain service or the root of an aggregate. Value objects, adapters and repositories have no test of their own.

A use case test has three parts:

1. **The test case** reads as Given, When, Then in the words of the domain. It names no double.
2. **The Testing API** of the use case, such as [`LoginTestApi`](../test/support/testing-api/login.test-api.ts), builds the use case and holds its doubles as private fields. The `given…` steps prepare the data, the `when…` steps call the use case, and the `then…` steps assert.
3. **The Object Mothers**, such as [`UserMother`](../test/support/object-mother/user-mother.ts), build domain data with the public factories.

A new collaborator of a use case changes only its Testing API, and no test case. The tests of the aspects, of `LevelValidators` and of the aggregate roots have the same shape. The endpoint tests use the Testing APIs of [`test/support/testing-api/http/`](../test/support/testing-api/http), so an endpoint case names no route and no token.

`pnpm lint` also fails on a test that asserts nothing and on a `when…` step without `await`. A `then…` step fails when no `when…` step ran.

### Check that the tests hold the behavior

Two small changes show that the tests follow the behavior and not the shape of the code. Make them one at a time on a local branch, run `pnpm test` and undo each one.

1. **A refactor that keeps the behavior.** Add the `Clock` port to the constructor of `LoginUseCase`, inject `CLOCK` in the `LOGIN` factory of `AppModule`, and give `LoginTestApi` a `FixedClock`. The tests stay green, and no test case changes.
2. **A change of behavior.** In `Standing.isBetterThan()` of [`standing.ts`](../src/domain/progress/standing.ts), compare the time before the moves. One test of [`get-global-leaderboard.use-case.spec.ts`](../test/unit/application/get-global-leaderboard.use-case.spec.ts) fails and shows the expected and the received board.

## Doubles of the stores

No test connects to a database, not even in memory. The tests give fast feedback and do not depend on PostgreSQL. Each double implements a port of `src/application/ports` and keeps its rows through the row mappers of `src/adapters/persistence`, so the tests run the mappers and no SQL.

| Port                 | Double                                                                           | What the double does not show                                                      |
| -------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `UserRepository`     | [`InMemoryUserRepository`](../test/support/auth/fakes.ts)                        | The SQL lookup by the key of the name, and the unique index                        |
| `ProgressRepository` | [`InMemoryProgressRepository`](../test/support/in-memory-progress-repository.ts) | The SQL filters and writes, the transaction, the advisory lock and the foreign key |
| `LevelRepository`    | [`InMemoryLevelRepository`](../test/support/in-memory-level-repository.ts)       | The order of the SQL, the write over a stored level, the lock and the `jsonb` type |
| `GlobalBoardReader`  | [`InMemoryLeaderboardReader`](../test/support/in-memory-leaderboard-reader.ts)   | The filter by `gameId` and the join that gives each username                       |
| `LevelBoardReader`   | [`InMemoryLeaderboardReader`](../test/support/in-memory-leaderboard-reader.ts)   | The filter by `gameId` and `levelId`, and the same join                            |

No double shows the migrations of `drizzle/` or the types that the PostgreSQL driver returns. A person reviews each change of `src/adapters/persistence` and `drizzle/`. The [design decisions](architecture/classes.md#decisions-to-check-with-the-team) list each guarantee that this review must read for.

[`TestStores`](../test/support/http/test-stores.ts) builds the doubles together for the endpoint tests and the contract check. `pnpm lint` fails when a file of `test/` imports `pg`, Drizzle, a Drizzle adapter or the database module.

## Contract tests

The contract is a Pact file that hexablock-app writes from its own tests. The CI job `contract` takes it from the `main` branch of the client and verifies it against this API.

```bash
PORT=3000 node --env-file=.env.example scripts/contract/start-provider.js &
pnpm contract:verify
PACT_FILE=test/fixtures/contract/provider-states.json pnpm contract:verify   # a local pact file
```

`BACKEND_URL` names the API to verify, and its default is `http://localhost:3000`. A missing pact or a pact with no interaction fails the run.

[`start-provider.js`](../scripts/contract/start-provider.js) starts `AppModule` on the doubles of the stores, so it needs no database. It also mounts `POST /v1/_pact/provider-states`, which prepares the data of each interaction. That endpoint writes data for anyone, so the command listens only on `127.0.0.1`, and the production start never mounts it. The `contract` job of hexablock-app starts the same command to verify its own pact.

### Provider states

Every parameter is optional. The states of one interaction add up, and the teardown after each interaction removes every row.

| State                                                  | Parameters and defaults                                                    | Values that it gives                                     |
| ------------------------------------------------------ | -------------------------------------------------------------------------- | -------------------------------------------------------- |
| `no account exists`                                    | None                                                                       | None                                                     |
| `an account exists`                                    | `username` (`ada`), `password` (`correct horse battery`)                   | `username`                                               |
| `a signed-in account exists`                           | `username`, `password`                                                     | `accessToken`, `userId`, `username`                      |
| `a level is stored`                                    | `gameId` (`hexa-fit`), `levelId` (`fit-01`)                                | `gameId`, `levelId`                                      |
| `the signed-in account has progress on a stored level` | Those of the two states above. The result has 3 stars and 12 moves.        | `accessToken`, `userId`, `username`, `gameId`, `levelId` |
| `several accounts have results on a stored level`      | `gameId`, `levelId`. `ada`, `grace` and `linus` sync 10, 12 and 14 moves.  | `accessToken` of `ada`, `gameId`, `levelId`              |
| `several accounts have high scores in a game`          | `gameId` (`hexa-lines`). `ada`, `grace` and `linus` sync 300, 200 and 100. | `accessToken` of `ada`, `gameId`                         |
| `a broken level is stored`                             | `gameId` (`hexa-fit`), `levelId` (`fit-01`). The section breaks its rule.  | `gameId`, `levelId`, `reason`                            |

`gameId` of a level state accepts `hexa-fit` and `hexa-sort`. A failed setup gets no teardown, so `no account exists` removes every row too: put it first among the states of an interaction. A state whose sign-in fails answers 400 with the status of the sign-in.

## Source files with no unit test

The unit tests run none of the statements of these files. The integration, endpoint and contract tests are not counted here. This command measures it again:

```bash
pnpm exec vitest run --coverage --coverage.include='src/**/*.ts' test/unit test/domain
```

- **`src`:** `main.ts`.
- **`src/adapters/clock`:** `performance-stopwatch.ts`, `system-clock.ts`.
- **`src/adapters/crypto`:** `random-user-id-generator.ts`, `scrypt-password-hasher.ts`.
- **`src/adapters/http`:** `auth-dto.mapper.ts`, `auth.controller.ts`, `bearer-token.ts`, `credentials.dto.ts`, `current-user.dto.ts`, `health.controller.ts`, `health.response.ts`, `http-error.filter.ts`, `leaderboard-dto.mapper.ts`, `leaderboard.controller.ts`, `leaderboard.dto.ts`, `level-dto.mapper.ts`, `level.dto.ts`, `levels.controller.ts`, `login.dto.ts`, `progress.controller.ts`, `progress.dto.ts`, `token.dto.ts`, `unauthorized.response.ts`.
- **`src/adapters/persistence`:** `drizzle-leaderboard-reader.ts`, `drizzle-level-repository.ts`, `drizzle-progress-repository.ts`, `drizzle-user-repository.ts`, `schema.ts`, `sql-state.ts`.
- **`src/application/ports`:** `clock.ts`, `global-board-reader.ts`, `level-board-reader.ts`, `level-repository.ts`, `logger.ts`, `password-hasher.ts`, `progress-repository.ts`, `stopwatch.ts`, `token-issuer.ts`, `user-id-generator.ts`, `user-repository.ts`.
- **`src/infrastructure`:** `app.module.ts`, `http-app.ts`.
- **`src/infrastructure/database`:** `connection.ts`, `database.module.ts`.

These files declare only types and interfaces, so they have no statement that a test can run:

- **`src/application`:** `use-case.ts`.
- **`src/application/aspects`:** `protected-ports.ts`.
- **`src/application/auth`:** `credentials.ts`, `session-token.ts`.
- **`src/application/levels`:** `invalid-levels.ts`, `listed-levels.ts`, `not-a-level-editor.ts`.
- **`src/application/ports`:** `leaderboard-entry.ts`.
- **`src/application/progress`:** `progress-problem.ts`, `progress-view.ts`.
- **`src/domain/level`:** `level-problem.ts`, `level-validator.ts`, `stored-level.ts`, `topology.ts`.
- **`src/domain/progress`:** `played-level.ts`.
- **`src/domain/shared`:** `bounds-receiver.ts`, `ordered.ts`, `value-receiver.ts`.
- **`src/domain/user`:** `password-verifier.ts`.

## Checks that only CI runs

The `verify` job runs `pnpm verify` and two more steps. The first one needs the npm registry, and the second one needs the Docker CLI:

```bash
pnpm audit --prod --audit-level high   # audits the production dependencies
docker compose config -q               # validates compose.yaml and starts nothing
```

CI also checks the commit messages with commitlint.

### Secret scan of the history

The `secrets` job runs [gitleaks](https://github.com/gitleaks/gitleaks) over every commit of the branch, on each pull request and each push to `main`. The job downloads a pinned release and checks its SHA-256. With that release on your `PATH`, this command repeats the scan:

```bash
gitleaks git --redact --no-banner --exit-code 1 --log-opts=HEAD .
```

When the job finds a secret:

1. Rotate the secret first. It is in the history from its first push, so a removal alone does not make it safe.
2. Remove it from the branch, and keep the new value out of Git.
3. When the rotated secret already reached `main`, add its fingerprint to [`.gitleaksignore`](../.gitleaksignore), with a `#` line above it that gives the reason. A reviewer checks each new line of that file.

`.gitleaksignore` also holds each finding that is no secret. A fingerprint reads `commit:file:rule:line`, and `--report-format json` gives it in the field `Fingerprint`.
