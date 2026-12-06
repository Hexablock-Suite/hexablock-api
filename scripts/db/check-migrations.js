// Fails when the schema carries a change that no migration in drizzle/
// covers (#302). It copies the committed migrations into a scratch folder,
// runs `drizzle-kit generate` against the copy, and compares the SQL files:
// a file that the copy gains means a schema change without its migration.
// `generate` reads no database, so the check needs no DATABASE_URL, and the
// committed drizzle/ folder stays untouched.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const repoRoot = resolve(import.meta.dirname, '../..');
const committedDrizzle = join(repoRoot, 'drizzle');
const schema = join(repoRoot, 'src/adapters/persistence/schema.ts');

const sqlFiles = (folder) => readdirSync(folder).filter((name) => name.endsWith('.sql'));

const scratch = mkdtempSync(join(tmpdir(), 'hexablock-drizzle-'));
try {
  // drizzle-kit reads its migration journal from paths relative to its own
  // working directory, so the scratch folder is the working directory of the
  // child process and `--out` names the copy inside it.
  cpSync(committedDrizzle, join(scratch, 'drizzle'), { recursive: true });
  const result = spawnSync(
    join(repoRoot, 'node_modules/.bin/drizzle-kit'),
    ['generate', '--dialect', 'postgresql', '--schema', schema, '--out', 'drizzle'],
    { cwd: scratch, encoding: 'utf8' },
  );
  if (result.status !== 0) {
    if (result.stdout) {
      console.error(result.stdout);
    }
    if (result.stderr) {
      console.error(result.stderr);
    }
    process.exit(1);
  }
  const drift = sqlFiles(join(scratch, 'drizzle')).filter(
    (name) => !sqlFiles(committedDrizzle).includes(name),
  );
  if (drift.length > 0) {
    console.error(
      `The schema has changes that no migration in drizzle/ covers (${drift.join(', ')}). Run \`pnpm db:generate\` and commit the new migration.`,
    );
    process.exit(1);
  }
  console.log('Every change of the schema has its migration in drizzle/.');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
