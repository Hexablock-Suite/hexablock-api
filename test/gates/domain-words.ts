import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';

const ROOT = resolve(import.meta.dirname, '../..');

// The folders that rule R-domain-words reads. The domain holds the rules of
// the game, and the ports say what the application needs from the outside.
// Neither names the delivery mechanism or the tool behind a port.
export const DOMAIN_WORD_FOLDERS: readonly string[] = ['src/domain', 'src/application/ports'];

// The words of the HTTP border and of the store that the gate refuses in a
// comment. Each pattern has no other meaning in the domain:
// - HTTP, OpenAPI and Swagger name the delivery mechanism and its contract.
// - A route, an endpoint and a status code exist only in that mechanism.
// - A method with a path, such as "PUT /v1/levels", names one route.
// - A three-digit status with answer, response, status or error, such as
//   "the 400 answer", names a status code.
// - "A client sends" names a request: the domain says what a value is, not
//   who sends it over the wire.
// - A lock is a tool of the store. A port says what the caller can count on,
//   such as two updates of one key that run one after the other.
// The list stays narrow on purpose. "client" alone, "request", "border",
// "row" and "block" stay allowed: a level problem reaches a client, a grid
// has rows, and the border is the word of the architecture. The word boundary keeps
// "Clock", "unlock" and "Hexablock" out of the lock pattern.
const COMMENT_WORDS: readonly RegExp[] = [
  /\bhttps?\b/gi,
  /\bopen ?api\b/gi,
  /\bswagger\b/gi,
  /\broutes?\b/gi,
  /\bend-?points?\b/gi,
  /\bstatus codes?\b/gi,
  /\b(?:GET|PUT|POST|PATCH|DELETE) \//g,
  /\b[1-5]\d{2} (?:answers?|responses?|status|errors?)\b/gi,
  /\bclients? sends?\b/gi,
  /\block(?:s|ed|ing)?\b/gi,
];

// A name is read word by word, so these patterns run on its words.
// "lockedUpdate" reads as "locked update", and "HttpStatus" as "http status".
const NAME_WORDS: readonly RegExp[] = [
  /\bhttps?\b/gi,
  /\bopen ?api\b/gi,
  /\bswagger\b/gi,
  /\broutes?\b/gi,
  /\bend ?points?\b/gi,
  /\bstatus codes?\b/gi,
  /\block(?:s|ed|ing)?\b/gi,
];

// Gives one key per site where a comment, a name or a file name of the files
// holds a word of the HTTP border or a lock, file by file. A key is
// "<file>:<line> <kind> <word>", for example
// "src/domain/level/level-problem.ts:6 comment PUT /". The kind is comment,
// name or file. In a file, the sites follow the order of the lines.
export function domainWordSitesOf(files: readonly string[]): string[] {
  return files.flatMap((file) =>
    domainWordSitesIn(file, readFileSync(resolve(ROOT, file), 'utf8')),
  );
}

// The sites of one source text. The gate reads the comments and the names,
// never a string: a string is a value of the code, such as a level problem.
export function domainWordSitesIn(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const sites: { line: number; key: string }[] = [];
  const lineOf = (position: number): number =>
    source.getLineAndCharacterOfPosition(position).line + 1;
  for (const word of matchesOf(NAME_WORDS, wordsOf(file))) {
    sites.push({ line: 1, key: `${file}:1 file ${word}` });
  }
  for (const block of commentBlocksOf(source)) {
    for (const pattern of COMMENT_WORDS) {
      for (const match of block.text.matchAll(pattern)) {
        const line = lineOf(block.positionOf(match.index));
        sites.push({ line, key: `${file}:${line} comment ${match[0]}` });
      }
    }
  }
  visit(source, source, (name) => {
    for (const word of matchesOf(NAME_WORDS, wordsOf(name.text))) {
      const line = lineOf(name.getStart(source));
      sites.push({ line, key: `${file}:${line} name ${word}` });
    }
  });
  return sites.sort((a, b) => a.line - b.line).map((site) => site.key);
}

// The text of a name as lowercase words: "lockedUpdate" gives "locked update".
function wordsOf(name: string): string {
  return name
    .replaceAll(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replaceAll(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replaceAll(/[^A-Za-z0-9]+/g, ' ')
    .toLowerCase();
}

function matchesOf(patterns: readonly RegExp[], text: string): string[] {
  return patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match[0]));
}

// Visits every node and token of the source and calls back for each name.
function visit(
  node: ts.Node,
  source: ts.SourceFile,
  onName: (name: ts.Identifier | ts.PrivateIdentifier) => void,
): void {
  if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
    onName(node);
  }
  for (const child of node.getChildren(source)) {
    visit(child, source, onName);
  }
}

// One run of comments with only white space between them, as one text. A
// phrase that wraps to the next comment line stays one phrase.
interface CommentBlock {
  readonly text: string;
  positionOf(index: number): number;
}

function commentBlocksOf(source: ts.SourceFile): CommentBlock[] {
  const ranges = commentRangesOf(source);
  const blocks: ts.CommentRange[][] = [];
  for (const range of ranges) {
    const last = blocks.at(-1)?.at(-1);
    if (last && source.text.slice(last.end, range.pos).trim() === '') {
      blocks.at(-1)?.push(range);
    } else {
      blocks.push([range]);
    }
  }
  return blocks.map((block) => blockOf(source.text, block));
}

// The text of the comments of a block, joined by one space, and the source
// position of each character of that text.
function blockOf(text: string, ranges: readonly ts.CommentRange[]): CommentBlock {
  let joined = '';
  const positions: number[] = [];
  for (const range of ranges) {
    if (joined !== '') {
      joined += ' ';
      positions.push(range.pos);
    }
    for (let position = range.pos; position < range.end; position += 1) {
      const character = text[position];
      joined += character === '\n' || character === '\r' ? ' ' : character;
      positions.push(position);
    }
  }
  return { text: joined, positionOf: (index) => positions[index] ?? 0 };
}

// Every comment of the source, once, in the order of the source. A comment is
// the leading or trailing trivia of a node or a token.
function commentRangesOf(source: ts.SourceFile): ts.CommentRange[] {
  const found = new Map<number, ts.CommentRange>();
  const collect = (node: ts.Node): void => {
    for (const range of [
      ...(ts.getLeadingCommentRanges(source.text, node.getFullStart()) ?? []),
      ...(ts.getTrailingCommentRanges(source.text, node.getEnd()) ?? []),
    ]) {
      found.set(range.pos, range);
    }
    for (const child of node.getChildren(source)) {
      collect(child);
    }
  };
  collect(source);
  return [...found.values()].sort((a, b) => a.pos - b.pos);
}
