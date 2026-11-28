import { z } from 'zod';
import { parseAgentResponse, timestamp } from '../../common/agent-response';
import { AgentMemoryDataError } from '../agent-memory-data.interface';

const string = z.string();
const path = string.min(1);
const entry = z.object({
  path,
  title: string,
  description: string,
  body: string,
  source: string,
  createdAt: timestamp,
  updatedAt: timestamp,
  document: string,
  size: z.bigint().nonnegative().max(BigInt(Number.MAX_SAFE_INTEGER)).transform(Number),
});

const documentEntry = entry.extend({ document: string.min(1) });

export const memoryIndexSchema = z.object({ index: string, root: path });
export const memoryEntrySchema = z.object({ entry });
export const memoryDocumentSchema = z.object({ entry: documentEntry });
export const memoryListSchema = z.object({ entries: z.array(entry) });
export const memoryHitsSchema = z.object({
  hits: z.array(z.object({ path, title: string, snippet: string })),
});
export const memoryTrashSchema = z.object({
  entries: z.array(
    z.object({ trashPath: path, originalPath: path, title: string, deletedAt: timestamp }),
  ),
});

export function mapMemoryData<T>(schema: z.ZodType<T>, data: unknown): T {
  return parseAgentResponse(schema, data, AgentMemoryDataError);
}
