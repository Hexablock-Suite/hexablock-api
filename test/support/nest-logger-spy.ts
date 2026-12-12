import { Logger } from '@nestjs/common';
import type { MockInstance } from 'vitest';

// The spy of the Nest logger of the app. The log lines of the aspects reach
// Logger.prototype, so a test can read every line that the app writes. The
// error line of HttpErrorFilter reaches it too (#372). The spies stay
// silent, and the Testing API that starts them restores them.
export function spyOnNestLogger(): {
  log: MockInstance;
  warn: MockInstance;
  error: MockInstance;
} {
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  return { log, warn, error };
}
