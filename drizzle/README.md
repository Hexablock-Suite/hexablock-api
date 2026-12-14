# drizzle

SQL migrations that `pnpm db:generate` writes from `src/adapters/persistence/schema.ts`. Never edit a committed migration; generate a new one. `pnpm db:migrate` applies them to `DATABASE_URL`. No test applies them (#498), so a person reviews each new migration.

`0003_username_key.sql` fails on a database that already holds a user. To bring a local compose database created before it that holds a user to the current schema, reset that database as [DEVELOPMENT.md](../docs/DEVELOPMENT.md#reset-the-local-database) describes. The reset deletes every row of the local database.
