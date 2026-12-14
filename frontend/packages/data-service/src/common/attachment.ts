import type { Attachment as WireAttachment } from '@batonai/proto/daemon/v1/agent-conversation';
import { z } from 'zod';
import { conversationFields } from './conversation-fields';
import { required, sequence } from './daemon-response';
import type { Attachment } from './session-types';

/** A message attachment in an event payload or a stored submission input. */
export const attachmentSchema = z
  .object({
    [conversationFields.resourceId]: z.string(),
    name: z.string(),
    [conversationFields.mimeType]: z.string(),
    size: z.int().nonnegative(),
  })
  .transform(
    (value): Attachment => ({
      resourceId: value.resource_id,
      name: value.name,
      mimeType: value.mime_type,
      size: value.size,
    }),
  );

export function mapAttachment(wire: WireAttachment | undefined): Attachment {
  const { resourceId, name, mimeType, size } = required(wire);
  return { resourceId, name, mimeType, size: sequence(size) };
}

/** Encodes an attachment with the daemon's snake_case keys. */
export function encodeAttachment({ resourceId, name, mimeType, size }: Attachment) {
  return {
    [conversationFields.resourceId]: resourceId,
    name,
    [conversationFields.mimeType]: mimeType,
    size,
  };
}
