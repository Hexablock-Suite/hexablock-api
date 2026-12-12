// Writes the class model as text: Mermaid files to docs/architecture/classes/text
// and D2 files to docs/architecture/classes/d2.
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
// Each text output: the script of the tool that writes it, and its folder.
const OUTPUTS = [
  { script: 'mermaid.mjs', folder: 'docs/architecture/classes/text' },
  { script: 'd2.mjs', folder: 'docs/architecture/classes/d2' },
];
const TOOL_REPOSITORY = 'https://github.com/Hexablock-Suite/.github.git';
const TOOL_COMMIT = '3bf884998a53771eccf761c42c8dd54dbb0cec85';

// A git hook sets GIT_DIR and its siblings for the repository that it serves.
// The clone of the tool is another repository, so its git commands run without them.
const plainEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
);

// The fetch of the pinned tool stops after this time, so a stalled connection cannot hold the gate.
const FETCH_TIMEOUT_MS = 120_000;

// The pinned tool is fetched once into node_modules/.cache, which git ignores.
// toolDirectory gives null when the fetch fails.
function toolDirectory() {
  if (process.env.DRAWIO_CLASES_DIR) {
    return resolve(process.env.DRAWIO_CLASES_DIR);
  }
  const clone = join(ROOT, 'node_modules/.cache/drawio-clases', TOOL_COMMIT);
  const tool = join(clone, 'tools/drawio-clases');
  if (!OUTPUTS.every((output) => existsSync(join(tool, output.script)))) {
    rmSync(clone, { recursive: true, force: true });
    mkdirSync(clone, { recursive: true });
    const git = (...args) =>
      execFileSync('git', ['-C', clone, ...args], {
        env: plainEnv,
        stdio: ['ignore', 'ignore', 'inherit'],
        timeout: FETCH_TIMEOUT_MS,
      });
    try {
      git('init', '--quiet');
      git('fetch', '--quiet', '--depth', '1', TOOL_REPOSITORY, TOOL_COMMIT);
      git('checkout', '--quiet', 'FETCH_HEAD');
    } catch {
      // A partial clone must not pass for the tool on the next run.
      rmSync(clone, { recursive: true, force: true });
      return null;
    }
  }
  return tool;
}

// run starts one script of the tool and gives its exit code.
function run(tool, script, args) {
  const result = spawnSync(process.execPath, [join(tool, script), ...args], { stdio: 'inherit' });
  return result.status ?? 1;
}

function main() {
  const check = process.argv.includes('--check');
  const tool = toolDirectory();
  if (tool === null) {
    console.error(
      `error: cannot fetch the tool drawio-clases at commit ${TOOL_COMMIT} from ${TOOL_REPOSITORY}. Check the network, or set DRAWIO_CLASES_DIR to a local copy of tools/drawio-clases.`,
    );
    return 1;
  }
  const work = mkdtempSync(join(tmpdir(), 'class-text-'));
  try {
    // merge.mjs writes the class model of this repository into the temp directory.
    // --working-tree also reads a change that no commit holds yet.
    if (run(tool, 'merge.mjs', [ROOT, work, '--working-tree']) !== 0) {
      console.error(
        'error: the tool drawio-clases could not compute the class model. Its message is above.',
      );
      return 1;
    }
    const model = readdirSync(work).find((name) => name.endsWith('.model.json'));
    if (model === undefined) {
      console.error('error: the tool drawio-clases wrote no class model.');
      return 1;
    }
    let status = 0;
    for (const output of OUTPUTS) {
      const args = [join(work, model), join(ROOT, output.folder), ...(check ? ['--check'] : [])];
      status = Math.max(status, run(tool, output.script, args));
      // The check runs each output, so one run names each file that differs.
      // The export stops at the first output that fails.
      if (!check && status !== 0) {
        return status;
      }
    }
    // A text output with --check ends with 1 when a committed file does not match the model.
    if (check && status === 1) {
      console.error(
        `Run \`pnpm diagrams:export\` and commit ${OUTPUTS.map((output) => output.folder).join(' and ')}.`,
      );
    }
    return status;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

process.exitCode = main();
