import { Logger } from '@nestjs/common';
import type { MockInstance } from 'vitest';

// The spy of the Nest logger of the app. The log lines of the aspects reach
// Logger.prototype, so a test can read every line that the app writes. The
// spies stay silent, and the afterEach of the test restores them.
export function spyOnNestLogger(): {
  log: MockInstance;
  warn: MockInstance;
} {
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  return { log, warn };
}
