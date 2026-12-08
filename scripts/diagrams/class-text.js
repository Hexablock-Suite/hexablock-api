// Writes the class model as Mermaid text to docs/architecture/classes/text.
// With --check, it writes nothing and fails when a committed file does not
// match the code. The tool drawio-clases of Hexablock-Suite/.github computes
// the class model from the code and the class views, and writes the files.
// TOOL_COMMIT pins the tool, so a change of the tool changes no file here.
// DRAWIO_CLASES_DIR names a local copy of tools/drawio-clases to use in place
// of the pinned one.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = join(ROOT, 'docs/architecture/classes/text');
const TOOL_REPOSITORY = 'https://github.com/Hexablock-Suite/.github.git';
const TOOL_COMMIT = '854a5dc127228358c70d2acfaa24976b1ccd533f';

// A git hook sets GIT_DIR and its siblings for the repository that it serves.
// The clone of the tool is another repository, so its git commands run without them.
const plainEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
);

// The pinned tool is fetched once into node_modules/.cache, which git ignores.
function toolDirectory() {
  if (process.env.DRAWIO_CLASES_DIR) {
    return resolve(process.env.DRAWIO_CLASES_DIR);
  }
  const clone = join(ROOT, 'node_modules/.cache/drawio-clases', TOOL_COMMIT);
  const tool = join(clone, 'tools/drawio-clases');
  if (!existsSync(join(tool, 'mermaid.mjs'))) {
    rmSync(clone, { recursive: true, force: true });
    mkdirSync(clone, { recursive: true });
    const git = (...args) =>
      execFileSync('git', ['-C', clone, ...args], {
        env: plainEnv,
        stdio: ['ignore', 'ignore', 'inherit'],
      });
    git('init', '--quiet');
    git('fetch', '--quiet', '--depth', '1', TOOL_REPOSITORY, TOOL_COMMIT);
    git('checkout', '--quiet', 'FETCH_HEAD');
  }
  return tool;
}

// run starts one script of the tool and gives its exit code.
function run(tool, script, args) {
  const result = spawnSync(process.execPath, [join(tool, script), ...args], { stdio: 'inherit' });
  return result.status ?? 1;
}

const check = process.argv.includes('--check');
const tool = toolDirectory();
const work = mkdtempSync(join(tmpdir(), 'class-text-'));
let status;
try {
  // merge.mjs writes the class model of this repository into the temp directory.
  // --working-tree also reads a change that no commit holds yet.
  status = run(tool, 'merge.mjs', [ROOT, work, '--working-tree']);
  if (status === 0) {
    const model = readdirSync(work).find((name) => name.endsWith('.model.json'));
    status = run(tool, 'mermaid.mjs', [join(work, model), OUT, ...(check ? ['--check'] : [])]);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
if (check && status !== 0) {
  console.error('Run `pnpm diagrams:export` and commit docs/architecture/classes/text.');
}
process.exitCode = status;
