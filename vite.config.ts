import { defineConfig } from 'vite-plus';

// Test titles follow should_<expected_result>_when_<condition> (spec S5).
// describe titles stay free.
const TEST_TITLE = '^should_[a-z0-9_]+_when_[a-z0-9_]+$';

// The domain and the application stay deterministic (spec S6). They also
// never call a delivery operation of a value object: only the border
// receives its value (#90).
const CORE_FILES = ['**/src/domain/**', '**/src/application/**'];
const USE_THE_PORT =
  'Take the instant as a parameter in src/domain or from the Clock port in src/application, and inject a seeded random source.';
const NO_AMBIENT_GLOBAL =
  'Take randomness, time or configuration from an injected port or parameter.';
// A use case reads all items of a request in one call of a port, so the
// cost of a request does not grow with its count of items (#217).
const APPLICATION_FILES = ['**/src/application/**'];
// A clean test names no test double (#297): the given, when and then steps
// of a Testing API run the scenario, and the doubles stay in the Testing API.
const CLEAN_TEST_FILES = [
  'test/unit/application/**',
  'test/unit/domain/**',
  'test/domain/**',
  'test/integration/**',
];
const NO_TEST_DOUBLE =
  'A clean test names no test double. The Testing API of test/support/testing-api/ creates and configures the doubles.';
// No test connects to a database, not even in memory (#498). A use case
// test, an endpoint test and the contract check run on the doubles of
// test/support/. The doubles keep rows through the row mappers of
// src/adapters/persistence, so the list leaves the mappers out.
const TEST_FILES = ['test/**'];
const NO_DATABASE_IMPORT = {
  group: [
    '@electric-sql/pglite',
    '@electric-sql/pglite/**',
    'pg',
    'pg/**',
    'postgres',
    'postgres/**',
    'drizzle-orm',
    'drizzle-orm/**',
    '**/adapters/persistence/drizzle-*',
    '**/infrastructure/database/**',
  ],
  message:
    'No test connects to a database, not even in memory. Use the doubles of test/support/, which keep rows through the row mappers of src/adapters/persistence.',
};
// A use case test asserts through the then steps of its Testing API (#254,
// API-NFR-01). The steps assert outside a test block by design.
const TESTING_API_FILES = ['test/support/testing-api/**'];
// A case calls one when step of its Testing API (API-NFR-01, #481). The rule
// reads the specs of test/ outside test/gates/ and test/support/, the e2e
// specs too.
const CASE_FILES = [
  'test/unit/**/*.spec.ts',
  'test/domain/**/*.spec.ts',
  'test/integration/**/*.spec.ts',
  'test/*.e2e-spec.ts',
];

export default defineConfig({
  lint: {
    // test/fixtures holds wrong examples on purpose. The lint script skips
    // them on the command line.
    ignorePatterns: ['dist/**', 'coverage/**'],
    plugins: ['typescript', 'unicorn', 'oxc', 'vitest'],
    jsPlugins: ['./scripts/lint/hexablock-plugin.js'],
    options: {
      typeAware: true,
    },
    env: {
      node: true,
    },
    rules: {
      'typescript/no-floating-promises': 'error',
      // A test asserts with expect, with a type assertion or with a then
      // step of a Testing API (#254). The first three names are the default
      // of the rule.
      'vitest/expect-expect': [
        'warn',
        { assertFunctionNames: ['expect', 'expectTypeOf', 'assertType', '*.then*'] },
      ],
      'vitest/valid-title': [
        'error',
        {
          mustMatch: {
            it: TEST_TITLE,
            test: TEST_TITLE,
          },
        },
      ],
    },
    overrides: [
      {
        files: CORE_FILES,
        rules: {
          'no-restricted-properties': [
            'error',
            { object: 'Math', property: 'random', message: USE_THE_PORT },
            { object: 'Date', property: 'now', message: USE_THE_PORT },
            { object: 'crypto', property: 'randomUUID', message: NO_AMBIENT_GLOBAL },
            { object: 'crypto', property: 'getRandomValues', message: NO_AMBIENT_GLOBAL },
            { object: 'performance', property: 'now', message: NO_AMBIENT_GLOBAL },
            { object: 'process', property: 'env', message: NO_AMBIENT_GLOBAL },
          ],
          'hexablock/no-current-date': 'error',
          'hexablock/no-delivery-call': 'error',
        },
      },
      {
        files: APPLICATION_FILES,
        rules: {
          'no-await-in-loop': 'error',
        },
      },
      {
        files: TEST_FILES,
        rules: {
          'no-restricted-imports': ['error', { patterns: [NO_DATABASE_IMPORT] }],
        },
      },
      // The last override that matches a file sets a rule for it. So this one
      // repeats the database imports of TEST_FILES, and it stays after it.
      {
        files: CLEAN_TEST_FILES,
        rules: {
          'no-restricted-globals': [
            'error',
            { name: 'vi', message: NO_TEST_DOUBLE },
            { name: 'vitest', message: NO_TEST_DOUBLE },
          ],
          'no-restricted-imports': [
            'error',
            {
              paths: [{ name: 'vitest', importNames: ['vi', 'vitest'], message: NO_TEST_DOUBLE }],
              patterns: [NO_DATABASE_IMPORT],
            },
          ],
        },
      },
      {
        files: TESTING_API_FILES,
        rules: {
          'vitest/no-standalone-expect': 'off',
          'hexablock/no-static-testing-api': 'error',
        },
      },
      {
        files: CASE_FILES,
        rules: {
          'hexablock/one-when-per-case': 'error',
        },
      },
    ],
  },
  // pre-commit runs these on staged files. Fixtures stay out of the lint run.
  staged: {
    '*.{ts,js,cjs,mjs}':
      'vp lint --deny-warnings --ignore-pattern "test/fixtures/**" --no-error-on-unmatched-pattern',
    '*': 'vp fmt --no-error-on-unmatched-pattern',
  },
  fmt: {
    // Generated files keep the format of the tool that writes them.
    ignorePatterns: [
      'dist/**',
      'coverage/**',
      'pnpm-lock.yaml',
      'openapi/openapi.json',
      'drizzle/meta/**',
      'docs/architecture/classes/text/**',
      'docs/architecture/classes/d2/**',
    ],
    singleQuote: true,
    trailingComma: 'all',
  },
});
