import { DOMAIN_SURFACE_BASELINE } from './domain-surface.baseline.js';
import {
  AGGREGATE_ROOTS,
  aggregateRootsIn,
  baselineDrift,
  surfaceSitesOf,
  typeScriptFilesIn,
} from './domain-surface.js';

// Gate of #102: a domain type keeps its fields private and has no getter. No
// string, number or Date crosses a public signature of src/domain. Three
// cases pass: a boolean query, the factory of a value object that takes the
// raw value, and the delivery operations (decision 15). An aggregate root
// has a private constructor, and no domain type declares snapshot() (#255).
// A public method of a class that only returns a stored part, or a copy of
// one, breaks the rule under any name (#397). A class that a namespace or a
// function declares breaks the rule like a class at the top level (#397).
// An interface that its module does not export is read when a public member
// of an exported class or interface of the file names it (#397).
// The baseline lists the sites that break the rule today. The list only
// shrinks.
const FIXTURES = 'test/fixtures/domain-surface';
const SITE =
  /^src\/domain\/\S+\.ts \S+ (field|get-accessor|set-accessor|get-method|parameter|return|constant|type|public-constructor|snapshot-method|field-read)$/;

describe('domain surface gate', () => {
  describe('rule', () => {
    const fixtureSites = surfaceSitesOf(typeScriptFilesIn(FIXTURES));

    // The sites of one fixture file, without the file path.
    const sitesIn = (file: string): string[] => {
      const prefix = `${FIXTURES}/${file} `;
      return fixtureSites
        .filter((site) => site.startsWith(prefix))
        .map((site) => site.slice(prefix.length));
    };

    // The sites of the classes of one fixture file that have these names.
    const sitesOfClasses = (file: string, ...names: string[]): string[] =>
      sitesIn(file).filter((site) => names.some((name) => site.startsWith(`${name}.`)));

    it('should_report_the_field_when_a_class_declares_a_public_field', () => {
      // The private field and the #private field pass.
      expect(sitesIn('public-field.ts')).toEqual(['Scoreboard.best field']);
    });

    it('should_report_each_field_when_a_class_declares_a_public_readonly_field', () => {
      // One field in the class body and one in the constructor.
      expect(sitesIn('public-readonly-field.ts')).toEqual([
        'Membership.gameId field',
        'Membership.userId field',
      ]);
    });

    it('should_report_each_property_when_an_exported_interface_declares_fields', () => {
      expect(sitesIn('interface-field.ts')).toEqual([
        'ScoreState.userId field',
        'ScoreState.best field',
      ]);
    });

    it('should_report_each_accessor_when_a_class_declares_a_get_and_a_set_accessor', () => {
      expect(sitesIn('get-accessor.ts')).toEqual([
        'Ledger.balance get-accessor',
        'Ledger.balance set-accessor',
      ]);
    });

    it('should_report_the_method_when_its_name_starts_with_get', () => {
      // A class method and an interface method. A private getter method passes.
      expect(sitesIn('get-method.ts')).toEqual([
        'Account.getOwner get-method',
        'ScoreSource.getBest get-method',
      ]);
    });

    it('should_report_each_parameter_when_a_public_signature_takes_a_string', () => {
      // A public constructor, a method and an interface method. A private method passes.
      expect(sitesIn('string-parameter.ts')).toEqual([
        'Greeting.constructor(text) parameter',
        'Greeting.rename(text) parameter',
        'Checker.verify(typed) parameter',
      ]);
    });

    it('should_report_each_return_type_when_a_public_signature_returns_a_number', () => {
      // A plain number, a number as a type argument and a function type.
      expect(sitesIn('number-return.ts')).toEqual([
        'Counter.count() return',
        'Counter.limitsOf() return',
        'Order() return',
      ]);
    });

    it('should_report_each_parameter_when_a_public_signature_takes_a_date', () => {
      expect(sitesIn('date-parameter.ts')).toEqual([
        'Timeline.recordAt(at) parameter',
        'startAt(at) parameter',
      ]);
    });

    it('should_report_each_constant_when_a_module_exports_a_string_constant', () => {
      // A template, a literal, a declared string and a list of numbers from
      // a call. A constant that the module does not export passes.
      expect(sitesIn('exported-constant.ts')).toEqual([
        'NAME_PATTERN constant',
        'GREETING constant',
        'TITLE constant',
        'LIMITS constant',
      ]);
    });

    it('should_report_the_method_when_its_body_only_returns_a_private_field', () => {
      // A private field, a #private field, a field of a field, and a body
      // where every branch returns a field.
      expect(sitesIn('stored-part-read.ts')).toEqual(
        expect.arrayContaining([
          'Scoreboard.best field-read',
          'Scoreboard.sealed field-read',
          'Scoreboard.leadGame field-read',
          'Scoreboard.either field-read',
        ]),
      );
    });

    it('should_report_the_method_when_its_body_returns_a_copy_of_a_private_field', () => {
      expect(sitesIn('stored-part-read.ts')).toEqual(
        expect.arrayContaining([
          'Scoreboard.spread field-read',
          'Scoreboard.sliced field-read',
          'Scoreboard.asSet field-read',
          'Scoreboard.copied field-read',
          'Scoreboard.recorded field-read',
          'Scoreboard.cloned field-read',
          'Scoreboard.cast field-read',
          'Scoreboard.parenthesized field-read',
        ]),
      );
    });

    it('should_report_the_method_when_the_class_is_not_exported', () => {
      expect(sitesIn('stored-part-read.ts')).toContain('Hidden.held field-read');
    });

    it('should_report_nothing_else_when_a_fixture_class_mixes_wrong_and_right_methods', () => {
      // The type alias that the module does not export reports no field.
      expect(sitesIn('stored-part-read.ts')).toEqual([
        'Scoreboard.best field-read',
        'Scoreboard.sealed field-read',
        'Scoreboard.leadGame field-read',
        'Scoreboard.spread field-read',
        'Scoreboard.sliced field-read',
        'Scoreboard.asSet field-read',
        'Scoreboard.copied field-read',
        'Scoreboard.recorded field-read',
        'Scoreboard.cloned field-read',
        'Scoreboard.cast field-read',
        'Scoreboard.parenthesized field-read',
        'Scoreboard.pending field-read',
        'Scoreboard.perhaps field-read',
        'Scoreboard.either field-read',
        'Hidden.held field-read',
        'Shelf.entry field-read',
      ]);
    });

    it('should_accept_the_method_when_it_returns_a_boolean', () => {
      // A written boolean and a boolean that the checker resolves.
      expect(sitesIn('stored-part-read.ts')).not.toContain('Tally.hasSeen field-read');
      expect(sitesIn('stored-part-read.ts')).not.toContain('Tally.isSeen field-read');
    });

    it('should_report_the_method_when_it_returns_a_promise_or_an_optional_boolean', () => {
      expect(sitesIn('stored-part-read.ts')).toEqual(
        expect.arrayContaining(['Scoreboard.pending field-read', 'Scoreboard.perhaps field-read']),
      );
    });

    it('should_report_the_method_when_the_class_is_a_class_expression', () => {
      expect(sitesIn('stored-part-read.ts')).toEqual(
        expect.arrayContaining(['Shelf.entry field-read']),
      );
    });

    it('should_accept_the_method_when_it_builds_a_new_value', () => {
      // A new Tally, a call of an operation, and a body with another return.
      const sites = sitesIn('stored-part-read.ts').filter((site) => site.startsWith('Tally.'));
      expect(sites).toEqual([]);
    });

    it('should_accept_the_method_when_it_is_private_or_static', () => {
      expect(sitesIn('stored-part-read.ts')).not.toContain('Tally.stored field-read');
      expect(sitesIn('stored-part-read.ts')).not.toContain('Tally.none field-read');
    });

    it('should_report_each_site_when_a_class_nested_in_a_namespace_breaks_the_rule', () => {
      // The class that keeps its fields private passes.
      expect(sitesOfClasses('nested-class.ts', 'Folio', 'Margin')).toEqual([
        'Folio.page field',
        'Folio.getPage get-method',
        'Folio.leaf field-read',
        'Folio.rename(text) parameter',
      ]);
    });

    it('should_report_each_site_when_a_class_nested_in_a_function_breaks_the_rule', () => {
      expect(sitesOfClasses('nested-class.ts', 'Entry')).toEqual([
        'Entry.owner field',
        'Entry.relabel(label) parameter',
      ]);
    });

    it('should_report_the_method_when_a_class_expression_nested_in_a_function_returns_a_stored_part', () => {
      expect(sitesOfClasses('nested-class.ts', 'Crate')).toEqual(['Crate.entry field-read']);
    });

    it('should_report_the_field_when_a_class_is_nested_in_a_method_of_a_class', () => {
      expect(sitesOfClasses('nested-class.ts', 'Plan')).toEqual(['Plan.bench field']);
    });

    it('should_accept_the_class_when_a_nested_class_keeps_its_fields_private', () => {
      expect(sitesOfClasses('nested-class.ts', 'Seal', 'Workshop')).toEqual([]);
    });

    it('should_read_the_interface_when_a_public_parameter_names_it', () => {
      expect(sitesIn('unexported-interface-leak.ts')).toContain('Draft.best field');
    });

    it('should_read_the_interface_when_a_written_return_type_names_it', () => {
      expect(sitesIn('unexported-interface-leak.ts')).toContain('Verdict.last field');
    });

    it('should_read_the_interface_when_the_checker_resolves_a_return_type_that_names_it', () => {
      expect(sitesIn('unexported-interface-leak.ts')).toContain('Outcome.total field');
    });

    it('should_read_the_interface_when_a_member_of_an_exported_interface_names_it', () => {
      expect(sitesIn('unexported-interface-leak.ts')).toContain('Pairing.left field');
    });

    it('should_read_the_interface_when_a_type_argument_or_a_union_names_it', () => {
      expect(sitesIn('unexported-interface-leak.ts')).toEqual(
        expect.arrayContaining(['Batch.size field', 'Echo.mark field']),
      );
    });

    it('should_report_nothing_else_when_only_a_private_member_names_the_interface_or_no_member_does', () => {
      expect(sitesIn('unexported-interface-leak.ts')).toEqual([
        'Draft.best field',
        'Verdict.last field',
        'Outcome.total field',
        'Pairing.left field',
        'Batch.size field',
        'Echo.mark field',
      ]);
    });

    it('should_accept_the_query_when_an_operation_returns_a_boolean', () => {
      expect(sitesIn('boolean-query.ts')).toEqual([]);
    });

    it('should_accept_the_factory_when_a_value_object_takes_the_raw_value', () => {
      // One raw value, two raw values, and a factory that returns a Result.
      expect(sitesIn('value-object-factory.ts')).toEqual([]);
    });

    it('should_report_the_raw_parameter_when_a_static_method_is_not_a_value_object_factory', () => {
      // An aggregate factory, a factory that also takes a domain value, and a
      // static query that returns a boolean.
      expect(sitesIn('factory-boundary.ts')).toEqual([
        'Session.begin(at) parameter',
        'Badge.award(at) parameter',
        'Badge.isTooLong(raw) parameter',
      ]);
    });

    it('should_accept_the_three_delivery_operations_when_a_value_object_declares_them', () => {
      // sendTo() has the shape of a delivery and another name, so it breaks the rule.
      expect(sitesIn('delivery-operations.ts')).toEqual(['Span.sendTo(receiver) parameter']);
    });
  });

  describe('baseline', () => {
    const domainSites = surfaceSitesOf(typeScriptFilesIn('src/domain'));
    const drift = baselineDrift(domainSites, DOMAIN_SURFACE_BASELINE);

    // #255: a root that the list names and src/domain no longer declares
    // would turn the check of its constructor off without a failure.
    it('should_find_each_listed_aggregate_root_when_the_gate_reads_each_file_of_src_domain', () => {
      expect(aggregateRootsIn(typeScriptFilesIn('src/domain'))).toEqual(
        [...AGGREGATE_ROOTS].sort(),
      );
    });

    it('should_list_every_site_when_the_gate_reads_each_file_of_src_domain', () => {
      expect(drift.unlisted, 'Fix each new site. Never add it to the baseline.').toEqual([]);
    });

    it('should_keep_no_stale_entry_when_the_gate_reads_each_file_of_src_domain', () => {
      expect(drift.stale, 'Remove each entry whose site is fixed.').toEqual([]);
    });

    // One entry per site, never a whole file: a file entry hides the next break in that file.
    it('should_name_one_site_when_each_baseline_entry_is_read', () => {
      expect(DOMAIN_SURFACE_BASELINE.filter((entry) => !SITE.test(entry))).toEqual([]);
    });

    it('should_report_the_entry_when_the_baseline_keeps_a_site_that_the_code_no_longer_has', () => {
      expect(baselineDrift(['a field'], ['a field', 'b field'])).toEqual({
        unlisted: [],
        stale: ['b field'],
      });
    });

    it('should_report_the_site_when_the_code_has_a_site_that_the_baseline_does_not_list', () => {
      expect(baselineDrift(['a field', 'b field'], ['a field'])).toEqual({
        unlisted: ['b field'],
        stale: [],
      });
    });
  });
});
