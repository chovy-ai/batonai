import { z } from 'zod';
import { AgentConversationDataError } from '../agent-conversation-data/contract/agent-conversation-data.interface';
export const providerSchema = z.enum(['claude', 'codex', 'antigravity']);
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AgentConversationDataError('invalid-response', { cause: result.error });
  }
  return result.data;
}

export function decodeJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (cause) {
    throw new AgentConversationDataError('invalid-response', { cause });
  }
}

export function required<T>(value: T | undefined): T {
  if (value === undefined) {
    throw new AgentConversationDataError('invalid-response');
  }
  return value;
}

export function sequence(value: bigint): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new AgentConversationDataError('invalid-response');
  }
  return n;
}
