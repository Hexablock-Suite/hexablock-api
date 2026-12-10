import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Gate R-ai-usage-log: docs/ai-usage-log.md lists its detail rows newest first, as
// CHANGELOG.md does (#327). Rows of one date keep any order.
const ROOT = resolve(import.meta.dirname, '../..');
const LOG = 'docs/ai-usage-log.md';
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// The date cell of each row of the table, without the header and the separator.
const datesOf = (markdown: string): string[] =>
  markdown
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) => line.split('|')[1].trim());

// Each row whose date is newer than the date of the row above it.
const rowsOutOfOrder = (dates: string[]): string[] =>
  dates.flatMap((date, index) =>
    index > 0 && date > dates[index - 1]
      ? [`row ${index + 1}: ${date} after ${dates[index - 1]}`]
      : [],
  );

describe('ai usage log', () => {
  it('should_list_the_rows_newest_first_when_the_detail_log_is_read', () => {
    const dates = datesOf(readFileSync(resolve(ROOT, LOG), 'utf8'));
    expect(dates.length).toBeGreaterThan(0);
    expect(dates.filter((date) => !DATE.test(date))).toEqual([]);
    expect(rowsOutOfOrder(dates)).toEqual([]);
  });
});
