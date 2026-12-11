import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8');
const headingsOf = (markdown: string, level: number): string[] =>
  [...markdown.matchAll(new RegExp(`^${'#'.repeat(level)} (.+)$`, 'gm'))].map((match) =>
    match[1].trim(),
  );

// Gate S7: the README sections of the project statement, in English.
const README_SECTIONS = [
  'Project Title & Badges',
  'Description',
  'Architecture',
  'Generic Engine',
  'Design Patterns',
  'SOLID Principles',
  'AOP',
  'Getting Started',
  'Running Tests',
  'AI Usage Documentation',
  'Contributing',
  'License',
];

const AI_USAGE_SECTIONS = ['Tools Used', 'Usage Log per Task', 'Critical Evaluation'];

// Rule R-classes-shape: no line of classes.md is longer than 6,000 code points.
// A longer decision goes on in paragraphs indented under its number (#249, #482).
const MAX_CLASSES_LINE_CODE_POINTS = 6000;

describe('docs skeleton', () => {
  it('should_list_required_sections_when_readme_is_read', () => {
    expect(headingsOf(read('README.md'), 2)).toEqual(README_SECTIONS);
  });

  it('should_list_required_sections_when_ai_usage_is_read', () => {
    expect(headingsOf(read('AI_USAGE.md'), 2)).toEqual(AI_USAGE_SECTIONS);
  });

  it('should_find_docs_index_when_docs_folder_is_read', () => {
    expect(existsSync(resolve(ROOT, 'docs/README.md'))).toBe(true);
  });

  it('should_find_no_line_longer_than_6000_code_points_when_classes_md_is_read', () => {
    const longLines = read('docs/architecture/classes.md')
      .split('\n')
      .map((line, index) => ({ line: index + 1, codePoints: Array.from(line).length }))
      .filter(({ codePoints }) => codePoints > MAX_CLASSES_LINE_CODE_POINTS);
    expect(longLines).toEqual([]);
  });
});
