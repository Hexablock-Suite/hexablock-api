# Development

This guide holds the local setup in detail: the commands, the environment variables, the level editors, the rate limit and the database. Start with [Getting Started](../README.md#getting-started). The deploy has its own guide, [DEPLOY.md](DEPLOY.md), and the tests have [TESTING.md](TESTING.md).

## Commands

| Command                | What it does                                                                                       |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| `pnpm start:dev`       | Runs the API on port 3000 and restarts it on each change.                                          |
| `pnpm verify`          | Runs the same checks as the `verify` job of CI, except [two](TESTING.md#checks-that-only-ci-runs). |
| `pnpm arch`            | Checks the dependency rule between the layers.                                                     |
| `pnpm openapi:export`  | Writes `openapi/openapi.json` from the built app.                                                  |
| `pnpm openapi:check`   | Fails when `openapi/openapi.json` differs from the built app.                                      |
| `pnpm diagrams:export` | Writes the class model as text in `docs/architecture/classes/`.                                    |
| `pnpm db:generate`     | Writes a SQL migration in `drizzle/` from the schema.                                              |
| `pnpm db:migrate`      | Applies the migrations of `drizzle/` to `DATABASE_URL`.                                            |

Run `pnpm openapi:export` after every HTTP change and commit the file. The client generates its API types from it.

## Node version

[`.node-version`](../.node-version) names the exact Node of CI. `engines.node` of `package.json` also accepts a newer Node 26. `engineStrict: true` in `pnpm-workspace.yaml` stops `pnpm install` and every `pnpm` script on any other version, with the error `ERR_PNPM_UNSUPPORTED_ENGINE`.

## Environment variables

`.env.example` is the template of `.env`, and `.gitignore` keeps `.env` out of Git.

| Variable           | Required | Default | What it sets                                                                                      |
| ------------------ | -------- | ------- | ------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`     | Yes      | None    | The PostgreSQL connection, as `postgres://user:password@host:port/database`.                      |
| `JWT_SECRET`       | Yes      | None    | The key of the session tokens, with at least 32 characters. Production refuses the example value. |
| `PORT`             | No       | `3000`  | The port of the HTTP server.                                                                      |
| `LEVEL_EDITOR_IDS` | No       | Empty   | The user ids that may update the levels, separated by commas.                                     |
| `AUTH_RATE_LIMIT`  | No       | `10`    | The requests per minute of one client to sign-up, and the same number to sign-in.                 |
| `TRUST_PROXY`      | No       | Empty   | The number of proxy hops in front of the API.                                                     |

The API does not start when a required variable is missing or when a value breaks its rule. The database pool connects on the first query, so `/v1/health` answers without a running database. Sign-up and sign-in need the database and its migrations.

## Session token

`POST /v1/auth/login` gives an access token that lasts 24 hours. Send it as `Authorization: Bearer <accessToken>`. The [table of endpoints](../README.md#description) says which routes need it. Without a valid token, those routes answer 401 with the `ErrorDto` body.

## Level editors

`PUT /v1/levels` needs a token of an account that `LEVEL_EDITOR_IDS` names. The list holds user ids and not usernames, because another person can sign up a name first.

1. Sign up, sign in and call `GET /v1/auth/me` with the token. The answer gives the `userId`.
2. Start the API with that id:

   ```bash
   export LEVEL_EDITOR_IDS=0b6f6a4e-1c2d-4e5f-8a9b-0c1d2e3f4a5b,6f1c1d0e-2b7a-4c55-9a51-0d6c7a1e8f01
   pnpm start:dev
   ```

With an empty list, no account can update the levels: a well-formed `PUT /v1/levels` answers 403, and a malformed body answers 400 first. An entry that is not a UUID stops the start.

## Rate limit of sign-up and sign-in

`AUTH_RATE_LIMIT` is the number of requests that one IP address may send to `POST /v1/auth/register` in one minute, and the same number to `POST /v1/auth/login`.

- A request over the limit answers 429 with the `ErrorDto` body and a `Retry-After` header.
- An answer under the limit carries `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset`.
- `off` turns the limit off, as the tests do. With `NODE_ENV=production`, `off` stops the start.
- The count is in the memory of the process, so a second instance of the API counts alone.

## Proxy hops

`TRUST_PROXY` tells the API which address of `X-Forwarded-For` is the client. With `1`, it is the rightmost address. When the variable is empty, the API trusts no forwarded header, and every client behind a proxy shares the address of that proxy.

Set the exact number of hops. A higher number lets a client invent its address, and for the same reason the value `true` stops the start ([Express, behind proxies](https://expressjs.com/en/guide/behind-proxies.html)). [DEPLOY.md](DEPLOY.md#limits-of-the-free-service) gives the number of the published service and the way to measure it.

## Database

[`compose.yaml`](../compose.yaml) runs a local PostgreSQL:

```bash
docker compose up -d --wait
export DATABASE_URL=postgres://hexablock:hexablock@localhost:5432/hexablock
pnpm db:migrate
docker compose down   # stops the database and keeps its data
```

[`schema.ts`](../src/adapters/persistence/schema.ts) declares four tables:

| Table           | What it holds                                    |
| --------------- | ------------------------------------------------ |
| `users`         | The accounts.                                    |
| `progress`      | One entry per user and `gameId`.                 |
| `level_results` | The level results of each progress entry.        |
| `levels`        | The level definitions, with the section as JSON. |

### Change the schema

1. Edit `schema.ts` and run `pnpm db:generate`. Never edit a committed migration.
2. Read the SQL file that it writes in [`drizzle/`](../drizzle). No test runs the migrations, so a person reviews each one.
3. Run `pnpm db:migrate` on the local database.

The migrator runs all the pending migrations in one transaction, and the repository has no down migrations. Correct a wrong migration with a new one. A migration that changes the rows of a database with users needs a written procedure before it runs on the published database.

### Reset the local database

The migration `0003_username_key.sql` adds a required column with no value, so it fails on a database that already holds a user. A local database that stopped before that migration and holds a user needs a reset.

**The reset deletes every row of the local database:** the users, the progress and the levels. Never run it on the published database.

```bash
docker compose down -v   # removes the volume of the database
docker compose up -d --wait
export DATABASE_URL=postgres://hexablock:hexablock@localhost:5432/hexablock
pnpm db:migrate
```
