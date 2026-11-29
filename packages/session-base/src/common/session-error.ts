import type { SessionError } from '../session-base/session-base.interface';
export function describeError(error: unknown): SessionError {
  return { message: error instanceof Error ? error.message : String(error) };
}
