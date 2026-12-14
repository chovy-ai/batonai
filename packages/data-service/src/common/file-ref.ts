import type { FileRef as WireFile } from '@batonai/proto/daemon/v1/file';
import { z } from 'zod';
import type { FileRef } from '../agent-conversation-data/contract/agent-conversation-data.interface';
import { conversationFields } from './conversation-fields';
import { required, sequence } from './daemon-response';
export const fileRefSchema = z
  .object({
    [conversationFields.fileId]: z.string(),
    name: z.string(),
    [conversationFields.mimeType]: z.string(),
    size: z.int().nonnegative(),
  })
  .transform((value) => ({
    fileId: value.file_id,
    name: value.name,
    mimeType: value.mime_type,
    size: value.size,
  }));
export function mapFile(wire: WireFile | undefined): FileRef {
  const { fileId, name, mimeType, size } = required(wire);
  return { fileId, name, mimeType, size: sequence(size) };
}
