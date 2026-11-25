import { create, fromJson, toJson } from '@bufbuild/protobuf';
import { type Timestamp, TimestampSchema } from '@bufbuild/protobuf/wkt';
import { z } from 'zod';

export const agentProvider = z.enum(['claude', 'codex', 'antigravity', 'scripted']);
export const stringMap = z.record(z.string(), z.string());
export const timestamp = z
  .object({
    seconds: z.bigint().min(-62135596800n).max(253402300799n),
    nanos: z.number().int().min(0).max(999999999),
  })
  .transform((value) => toJson(TimestampSchema, create(TimestampSchema, value)));

export function parseAgentResponse<T>(
  schema: z.ZodType<T>,
  value: unknown,
  ErrorType: new (options?: ErrorOptions) => Error,
): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ErrorType({ cause: result.error });
  }
  return result.data;
}

export function encodeTimestamp(value: string | undefined): Timestamp | undefined {
  return value === undefined ? undefined : fromJson(TimestampSchema, value);
}
