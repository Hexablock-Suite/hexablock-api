import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Gate R-class-text-drift: scripts/diagrams/class-text.js runs the tool drawio-clases.
// These tests give the script a stub tool through DRAWIO_CLASES_DIR, so they need no network
// and they write no file of docs/architecture/classes/text.
const SCRIPT = path.resolve(process.cwd(), 'scripts/diagrams/class-text.js');
const HINT = 'Run `pnpm diagrams:export` and commit docs/architecture/classes/text.';

// The stub of merge.mjs prints its options, writes a model file unless STUB_MODEL is "none",
// and ends with STUB_MERGE_EXIT.
const MERGE_STUB = [
  "import { writeFileSync } from 'node:fs';",
  "import { join } from 'node:path';",
  "if (process.env.STUB_MODEL !== 'none') writeFileSync(join(process.argv[3], 'stub.model.json'), '{}');",
  "console.log('merge ' + process.argv.slice(4).join(' '));",
  'process.exitCode = Number(process.env.STUB_MERGE_EXIT ?? 0);',
].join('\n');
// The stub of mermaid.mjs prints its options and ends with STUB_MERMAID_EXIT.
const MERMAID_STUB = [
  "console.log('mermaid ' + process.argv.slice(4).join(' '));",
  'process.exitCode = Number(process.env.STUB_MERMAID_EXIT ?? 0);',
].join('\n');

describe('class text gate (R-class-text-drift)', () => {
  let tool: string;

  beforeAll(() => {
    tool = mkdtempSync(path.join(tmpdir(), 'class-text-stub-'));
    writeFileSync(path.join(tool, 'merge.mjs'), MERGE_STUB);
    writeFileSync(path.join(tool, 'mermaid.mjs'), MERMAID_STUB);
  });

  afterAll(() => {
    rmSync(tool, { recursive: true, force: true });
  });

  const run = (args: string[], env: Record<string, string> = {}) =>
    spawnSync(process.execPath, [SCRIPT, ...args], {
      encoding: 'utf8',
      env: { ...process.env, DRAWIO_CLASES_DIR: tool, ...env },
    });

  it('should_read_the_working_tree_and_only_check_when_the_check_option_is_given', () => {
    const check = run(['--check']);
    expect(check.status).toBe(0);
    expect(check.stdout).toContain('merge --working-tree');
    expect(check.stdout).toContain('mermaid --check');

    const exported = run([]);
    expect(exported.status).toBe(0);
    expect(exported.stdout).not.toContain('--check');
  });

  it('should_fail_and_name_the_export_command_when_the_text_differs_from_the_code', () => {
    const result = run(['--check'], { STUB_MERMAID_EXIT: '1' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(HINT);
  });

  it('should_fail_without_the_export_hint_when_the_tool_cannot_compute_the_model', () => {
    const result = run(['--check'], { STUB_MERGE_EXIT: '1' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('could not compute the class model');
    expect(result.stderr).not.toContain(HINT);
    expect(result.stdout).not.toContain('mermaid');
  });

  it('should_fail_with_a_clear_message_when_the_tool_writes_no_model', () => {
    const result = run(['--check'], { STUB_MODEL: 'none' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('wrote no class model');
  });
});
