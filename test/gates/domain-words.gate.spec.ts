import { typeScriptFilesIn } from './domain-surface.js';
import { DOMAIN_WORD_FOLDERS, domainWordSitesIn, domainWordSitesOf } from './domain-words.js';

// Gate of rule R-domain-words for the words of the HTTP border and the lock
// of the store (#470). The class of 2026-11-14 forbids the language of
// infrastructure in the domain, and the class of 2026-10-30 puts the ports
// in the application layer with no infrastructure term. domain-words.ts
// lists the words and the reason of each. The words of the database stay a
// review act (#177).
describe('domain words gate (R-domain-words)', () => {
  describe('rule', () => {
    it('should_report_each_site_when_a_comment_or_a_name_holds_a_word_of_the_http_border', () => {
      const text = [
        '// The client sees the codes through PUT /v1/levels, in the order of the',
        '// 400 answer. The HTTP adapter builds the OpenAPI pattern.',
        '// Each route has an endpoint and a status code. A client sends the moves.',
        'export class RouteTable {',
        '  /* Runs the change while it holds a lock for the key. */',
        '  lockedUpdate(): void {}',
        '}',
      ].join('\n');

      expect(domainWordSitesIn('src/domain/sample.ts', text)).toEqual([
        'src/domain/sample.ts:1 comment PUT /',
        'src/domain/sample.ts:2 comment HTTP',
        'src/domain/sample.ts:2 comment OpenAPI',
        'src/domain/sample.ts:2 comment 400 answer',
        'src/domain/sample.ts:3 comment route',
        'src/domain/sample.ts:3 comment endpoint',
        'src/domain/sample.ts:3 comment status code',
        'src/domain/sample.ts:3 comment client sends',
        'src/domain/sample.ts:4 name route',
        'src/domain/sample.ts:5 comment lock',
        'src/domain/sample.ts:6 name locked',
      ]);
    });

    it('should_report_the_file_when_its_name_holds_a_word_of_the_http_border', () => {
      expect(domainWordSitesIn('src/domain/http-codes.ts', 'export {};')).toEqual([
        'src/domain/http-codes.ts:1 file http',
      ]);
    });

    it('should_report_nothing_when_a_text_holds_only_words_of_the_domain', () => {
      // A string is a value of the code, not a comment. Clock, unlock and
      // Hexablock hold "lock" inside a longer word. A client, a request, a
      // row and the border are words of the domain and of the architecture.
      const text = [
        '// A client sees the code of the field. A row of the board is a rank.',
        '// The Clock port gives the instant. A level can unlock the next one.',
        '// Hexablock stores the result at the border of one request.',
        "export const CODE = 'GET /v1/levels lock 404 answer';",
        'export class Clock {}',
      ].join('\n');

      expect(domainWordSitesIn('src/domain/clock.ts', text)).toEqual([]);
    });
  });

  it('should_find_no_word_of_the_http_border_when_the_domain_and_the_ports_are_read', () => {
    const files = DOMAIN_WORD_FOLDERS.flatMap((folder) => typeScriptFilesIn(folder));

    expect(files.length).toBeGreaterThan(0);
    expect(domainWordSitesOf(files)).toEqual([]);
  });
});
