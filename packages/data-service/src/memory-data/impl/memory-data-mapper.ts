import { z } from 'zod';
import { parseAgentResponse, timestamp } from '../../common/agent-response';
import { MemoryDataError } from '../memory-data.interface';

const string = z.string();
const nonEmpty = string.min(1);
const ownerKind = z.enum(['user', 'repository', 'agent']);
const optionalTimestamp = timestamp.optional();
const byteSize = z.bigint().nonnegative().max(BigInt(Number.MAX_SAFE_INTEGER)).transform(Number);

const memoryStoreSchema = z.object({
  ownerKind,
  ownerId: nonEmpty,
  root: nonEmpty,
  fileCount: z.number().int().nonnegative(),
  totalBytes: byteSize,
  pendingNotes: z.number().int().nonnegative(),
  pendingMarks: z.number().int().nonnegative(),
  lastDreamingAt: optionalTimestamp,
  lastDreamingStatus: string,
  lastDreamingError: string,
});

const memoryFileSchema = z.object({
  path: nonEmpty,
  size: byteSize,
  updatedAt: optionalTimestamp,
});

const memoryFileContentSchema = z.object({
  path: nonEmpty,
  content: string,
  size: byteSize,
  updatedAt: optionalTimestamp,
  binary: z.boolean(),
});

const memorySettingsSchema = z.object({
  dreamingProvider: string,
  dreamingModel: string,
  dreamingReasoningEffort: string,
  dreamingHour: z.number().int().min(0).max(23),
});

const dreamingRunSchema = z.object({
  id: string,
  startedAt: optionalTimestamp,
  endedAt: optionalTimestamp,
  status: string,
  notesProcessed: z.number().int().nonnegative(),
  marksProcessed: z.number().int().nonnegative(),
  sessionsExported: z.number().int().nonnegative(),
  provider: string,
  model: string,
  error: string,
});

export const listMemoryStoresSchema = z.object({
  stores: z.array(memoryStoreSchema),
});

export const listMemoryFilesSchema = z.object({
  root: nonEmpty,
  files: z.array(memoryFileSchema),
});

export const readMemoryFileSchema = z.object({
  file: memoryFileContentSchema,
});

export const memorySettingsEnvelopeSchema = z.object({
  settings: memorySettingsSchema,
});

export const listDreamingRunsSchema = z.object({
  lastCutoffAt: optionalTimestamp,
  runs: z.array(dreamingRunSchema),
});

export const runDreamingSchema = z.object({
  queuedStores: z.number().int().nonnegative(),
});

export function mapMemoryData<T>(schema: z.ZodType<T>, data: unknown): T {
  return parseAgentResponse(schema, data, MemoryDataError);
}
