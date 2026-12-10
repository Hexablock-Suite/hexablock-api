# Deploy

[`render.yaml`](../render.yaml) declares how the team publishes the API: one web service on the free plan of
[Render](https://render.com/docs/blueprint-spec), native Node runtime, one instance, region
`virginia`. The database is a free [Neon](https://neon.com/docs/introduction/regions) Postgres in
AWS US East (N. Virginia), `aws-us-east-1`. Neon replaces a free Render Postgres, which expires 30
days after its creation ([#312](https://github.com/Hexablock-Suite/hexablock-api/issues/312)).
[#313](https://github.com/Hexablock-Suite/hexablock-api/issues/313) prepares the accounts and the
repository access. The service runs at <https://hexablock-api-qb26.onrender.com>: its
[`/v1/health`](https://hexablock-api-qb26.onrender.com/v1/health) and [`/docs`](https://hexablock-api-qb26.onrender.com/docs) answered 200 on 2026-12-07. Give this
address to a client only after step 8 of [First publication](#first-publication).

| Field of `render.yaml`             | What it does                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `buildCommand`                     | Installs from the lockfile and builds. `--prod=false` keeps `nest` and `drizzle-kit`, which are development dependencies. |
| `startCommand`                     | Applies the pending `drizzle/` migrations with `drizzle-kit migrate`, then starts `node dist/main.js`.                    |
| `healthCheckPath: /v1/health`      | Render asks this path. It answers without the database.                                                                   |
| `autoDeployTrigger: checksPass`    | Render deploys a commit of `main` only after its CI checks pass.                                                          |
| `NODE_ENV`, `VP_GIT_HOOKS`         | `production`, and `0` so that the install adds no Git hook.                                                               |
| `JWT_SECRET`                       | Render generates the value (`generateValue: true`).                                                                       |
| `DATABASE_URL`, `LEVEL_EDITOR_IDS` | A person enters the values in the Render dashboard (`sync: false`).                                                       |

`AUTH_RATE_LIMIT` stays unset, so the limit is 10. `render.yaml` sets no `TRUST_PROXY` yet: the
number of proxy hops comes from a measurement on the published service (see
[Limits of the free service](#limits-of-the-free-service)). No secret goes into `render.yaml`, an
issue or a pull request. The API sets no CORS header: the delivered client is the Android app.

## First publication

The person who publishes runs these steps once, in this order
([#158](https://github.com/Hexablock-Suite/hexablock-api/issues/158),
[#312](https://github.com/Hexablock-Suite/hexablock-api/issues/312)):

1. Create the Neon project in `aws-us-east-1` and copy its connection string, with TLS required.
2. When `render.yaml` is on `main`, create a Render Blueprint from it. This creates the service.
   Enter the connection string as `DATABASE_URL`, and leave `LEVEL_EDITOR_IDS` empty: the deploy
   account does not exist yet. Render asks for a `sync: false` value only when it creates the
   Blueprint; set a later value on the environment page of the service.
3. Read the log of the first deploy. It must show the Node and pnpm versions of this repository and
   the success line of `drizzle-kit migrate`. That line names no migration, and it is the same when
   no migration is pending: the table `drizzle.__drizzle_migrations` of the database holds one row
   per applied migration. Then check that `/v1/health` of the service answers 200 and that `/docs`
   opens.
4. Sign up the deploy account on the service, sign it in, and read its `userId` from
   `GET /v1/auth/me`. Keep its credentials in the private store of the team. Its token lasts 24
   hours.
5. Enter that id as `LEVEL_EDITOR_IDS` in the Render dashboard and redeploy.
6. In a checkout of hexablock-app at the release that players get, set `BACKEND_URL` to the address
   of the service and `LEVEL_EDITOR_TOKEN` to a token of the deploy account. Run
   `pnpm levels:load`. The command sends the bundled level files of `src/adapters/levels/` to
   `PUT /v1/levels` as they are (S3-02).
7. In the same checkout, run `pnpm levels:check`. It fails when a bundled file differs from the
   stored copy. A stored copy with a higher `version` than its bundled file is not a drift: the
   version rule of S3-10 keeps the higher copy.
8. Give the address of the service to a client, such as the release build of the app, only after
   both commands pass.

Render sends traffic to the service when its health check passes. It does not wait for the levels.
Until the load runs, the board of a bundled level answers 404 (API-FR-03), and a sync that carries
a result of a bundled level answers 400 with `unknown-level` and stores nothing of that sync
(DS-6). The load is safe to repeat: an equal `version` replaces the stored copy with the same level,
because the copy repeats the stored content; an equal `version` with other content gets
`changed-content`, and a lower `version` keeps the stored copy and gets `older-version`. The README
of hexablock-app gives the options of both commands.

## Later updates

- A merge into `main` publishes the API. Render waits for the CI checks of the commit, and it does
  not deploy when a check fails or when the commit has no check
  ([Render, deploys](https://render.com/docs/deploys)). No person runs `pnpm db:migrate`.
- The start command applies the pending migrations. When a command of a deploy fails, the deploy
  fails and the previous version keeps running. The previous version also serves while the new one
  starts, so a migration must not break it.
- The repository has no down migrations. A rollback, or a deploy that fails after its migrations
  ran, leaves an older version of the API on the newer schema. Correct a wrong migration with a new
  one.
- When a release of the app changes a bundled level file, run `pnpm levels:load` and
  `pnpm levels:check` as above before players get that release.
- During a defense, nothing merges into `main`.

**Level versions.** A new version of a level keeps at least as many star thresholds, and a level
with results is not removed from the store by hand. The rule binds whoever edits a bundled level
file of hexablock-app, and whoever works on the database. No gate holds it: `PUT /v1/levels`
accepts an equal `version` only when the copy repeats the stored content, and a higher `version`
whatever its content (S3-10). A change that breaks it can make each sync of that game answer
400 for a player with an old result. Decision 22 of
[classes.md](architecture/classes.md#decisions-to-check-with-the-team) gives the reason and
the limit.

## Limits of the free service

- **One instance.** The sign-in throttle counts in the memory of that instance. It assumes that one
  instance runs: a second instance would count alone.
- **Proxy.** Render puts a proxy in front of the service. `render.yaml` sets no `TRUST_PROXY` yet,
  so the API counts by the address of the connection. The players that arrive through one address of
  the proxy share one count: one client can use up the limit, and the others get 429.
  [#264](https://github.com/Hexablock-Suite/hexablock-api/issues/264) stays open
  until a person measures the number of proxy hops on the published service.
- **Measure `TRUST_PROXY`.** Start with `1` in the Render dashboard and redeploy. Then, from one
  network and within one minute, send `POST /v1/auth/login` three times with no `X-Forwarded-For`
  header, and three more times with a different invented address in that header each time. Read
  `X-RateLimit-Remaining`. The number is too high when the plain requests fall by one each time
  (`9`, `8`, `7`) and each invented request gets a new count (`9`, `9`, `9`). On any other reading,
  raise the number by one and repeat. At the first number that is too high, take one less: if `1` is
  too high, set no value. One reading at a lower number proves nothing, because a number that is too
  low counts the address of a proxy, and an invented header gets no new count there either. If `5` is
  not too high yet, set no value and record the readings on the issue.
- **Check the chosen number.** Redeploy with it. The plain requests of one network fall by one each
  time, an invented `X-Forwarded-For` header gets no new count, and from two different networks the
  remaining count falls independently. Then write the number into `render.yaml`, and record it with
  these checks on the issue.
- **Sleep.** A free web service sleeps after 15 minutes with no inbound traffic, and its wake takes
  about one minute ([Render, free services](https://render.com/docs/free)). No scheduled ping keeps
  it awake. **Warm-up before a demo:** a few minutes before it, open `/v1/health` of the service and
  sign in, and keep some traffic until the demo ends. A paid instance has no sleep. `render.yaml`
  declares `plan: free`, and the next Blueprint sync overwrites a dashboard change that conflicts
  with the file ([Render, Blueprints](https://render.com/docs/infrastructure-as-code)).
- **The health check does not test the database.** A database outage does not restart the API, and a
  200 from `/v1/health` does not show that sign-in works. The migration at start does need the
  database.

## Not verified yet

The first deploy must confirm these points:

- The Node version of the build. Render documents that `.node-version` selects it, unless the
  dashboard sets `NODE_VERSION`, which comes first
  ([Render, Node.js version](https://render.com/docs/node-version)). Set no `NODE_VERSION`.
- The pnpm version of the build. Render lists pnpm in its native runtimes, but the Blueprint,
  Node.js version and native runtime pages do not say that it reads `packageManager` of
  `package.json` (pnpm 11.23.0).
- That `pg` connects to Neon with its TLS connection string.
- The number of proxy hops in front of the service, for `TRUST_PROXY`.
- That the Blueprint form accepts an empty `LEVEL_EDITOR_IDS`. Enter no placeholder: a value that is
  not a user id stops the start.

If Render cannot use the Node or the pnpm version, record the build log and open an issue for a
Dockerfile.
