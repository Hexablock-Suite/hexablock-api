import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Gates of the diagram marks (decision 26 of docs/architecture/classes.md).
// A planned mark in the generated text names a type, a member or a line that
// the code does not have. A dashed frame means an aggregate, so no other box
// or frame of a view has dashes.
const ROOT = resolve(import.meta.dirname, '../..');
const TEXT_FOLDERS = ['docs/architecture/classes/text', 'docs/architecture/classes/d2'];
const VIEW_FOLDERS = [
  'docs/architecture/classes/views',
  'docs/architecture/extensibility/views',
  'docs/architecture/layers/views',
  'docs/architecture/flows/views',
];

const PLANNED_MARK = /\bplanned\b|«Sprint \d+»/i;

// The README of a text folder explains the marks, so the gate does not read it.
const filesIn = (folders: string[], extension: RegExp): string[] =>
  folders.flatMap((folder) =>
    readdirSync(resolve(ROOT, folder))
      .filter((name) => extension.test(name) && name !== 'README.md')
      .map((name) => `${folder}/${name}`),
  );

const read = (file: string): string => readFileSync(resolve(ROOT, file), 'utf8');

const plannedMarksIn = (file: string, text: string): string[] =>
  text
    .split('\n')
    .flatMap((line, index) =>
      PLANNED_MARK.test(line) ? [`${file}:${index + 1} ${line.trim()}`] : [],
    );

// The parts of a view that the dashes rule reads: comments, shapes and texts.
const VIEW_TOKEN =
  /<!--\s*(?<comment>[\s\S]*?)\s*-->|<(?<shape>rect|polygon|path)\b(?<attributes>[^>]*)>|<text\b[^>]*>\s*(?<label>[\s\S]*?)\s*<\/text>/g;

// A path is a frame only when it is closed. An open path is a line.
const isDashedFrame = (shape: string, attributes: string): boolean =>
  attributes.includes('stroke-dasharray') &&
  (shape !== 'path' || /\bd="[^"]*z\s*"/i.test(attributes));

// UML draws the box of the type parameters with dashes. Every view draws that
// box 18 units high, and no class box is so low.
const TYPE_PARAMETER_BOX = /\bheight="18"/;
// A fragment of a sequence diagram can have dashes. Its comment names it.
const FRAGMENT_SECTION = /^Combined fragment\b/;
// The text after the shape names an aggregate, or a row of the legend.
const DASHED_LABEL = /^(Aggregate ·|Aggregate frame ·|Corner box · type parameters)/;

const dashedFramesIn = (file: string, html: string): string[] => {
  const tokens = [...html.matchAll(VIEW_TOKEN)];
  let section = '';
  return tokens.flatMap((token, index) => {
    const { comment, shape, attributes = '' } = token.groups ?? {};
    section = comment ?? section;
    if (shape === undefined || !isDashedFrame(shape, attributes)) return [];
    const label =
      tokens.slice(index + 1).find((next) => next.groups?.label !== undefined)?.groups?.label ?? '';
    const isUmlMark = TYPE_PARAMETER_BOX.test(attributes) || FRAGMENT_SECTION.test(section);
    if (isUmlMark || DASHED_LABEL.test(label)) return [];
    return [`${file}:${html.slice(0, token.index).split('\n').length} ${label}`];
  });
};

describe('diagram marks', () => {
  it('should_report_each_planned_mark_when_a_text_holds_one', () => {
    const text = [
      'class LevelHints {',
      '  <<planned>>',
      '}',
      'LevelHints ..> LevelDefinition : planned hint 1',
      'class LevelPack["LevelPack «Sprint 4»"]',
      'class PlannedRoute',
    ].join('\n');

    expect(plannedMarksIn('view.md', text)).toEqual([
      'view.md:2 <<planned>>',
      'view.md:4 LevelHints ..> LevelDefinition : planned hint 1',
      'view.md:5 class LevelPack["LevelPack «Sprint 4»"]',
    ]);
  });

  it('should_find_no_planned_mark_when_the_generated_text_is_read', () => {
    const files = filesIn(TEXT_FOLDERS, /\.(md|d2)$/);

    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap((file) => plannedMarksIn(file, read(file)))).toEqual([]);
  });

  it('should_report_only_the_frames_that_are_no_aggregate_and_no_uml_mark_when_a_view_has_dashes', () => {
    const html = [
      '<!-- Group frame: the aggregate -->',
      '<path d="M0 0 L9 0 L9 9 Z" stroke-dasharray="9,4" /><text>Aggregate · User · decision 16</text>',
      '<!-- Relationships -->',
      '<path d="M0 0 L9 0" stroke-dasharray="5,4" /><line x1="0" stroke-dasharray="5,4" />',
      '<!-- Class: Clock (PART 2 · VIEW 2) -->',
      '<rect x="0" height="48" stroke-dasharray="4,3" /><text>PART 2 · VIEW 2</text>',
      '<rect x="0" height="18" stroke-dasharray="4,3" /><text>TSection</text>',
      '<!-- Combined fragment: alt [user is null] -->',
      '<rect x="0" stroke-dasharray="4,3" /><text>alt</text>',
      '<!-- Legend -->',
      '<rect x="0" stroke-dasharray="4,3" /><text>Corner box · type parameters</text>',
      '<rect x="0" stroke-dasharray="9,4" /><text>Aggregate frame · root and its members</text>',
      '<rect x="0" stroke-dasharray="4,4" /><text>Dashed frame · pattern or group</text>',
    ].join('\n');

    expect(dashedFramesIn('view.html', html)).toEqual([
      'view.html:6 PART 2 · VIEW 2',
      'view.html:13 Dashed frame · pattern or group',
    ]);
  });

  it('should_find_only_the_frames_of_the_aggregates_and_the_uml_marks_dashed_when_the_views_are_read', () => {
    const files = filesIn(VIEW_FOLDERS, /\.html$/);

    expect(files.length).toBeGreaterThan(0);
    expect(files.flatMap((file) => dashedFramesIn(file, read(file)))).toEqual([]);
  });
});
