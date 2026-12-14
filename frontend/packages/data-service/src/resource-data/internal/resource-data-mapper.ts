import type { DescMessage, JsonValue, MessageShape } from '@bufbuild/protobuf';
import { fromJson } from '@bufbuild/protobuf';
import { ResourceDataError } from '../contract/resource-data.interface';

/** snake_case keys of cloud request bodies. */
export const resourceFields = {
  mimeType: 'mime_type',
  partNumbers: 'part_numbers',
  resourceIds: 'resource_ids',
} as const;

/** Reads a cloud reply's snake_case JSON data as a proto message. */
export function parseReply<Desc extends DescMessage>(
  schema: Desc,
  data: unknown,
): MessageShape<Desc> {
  try {
    return fromJson(schema, (data ?? {}) as JsonValue, { ignoreUnknownFields: true });
  } catch (cause) {
    throw new ResourceDataError('invalid-response', { cause });
  }
}

/** Hex SHA-256 of the blob's content. */
export async function sha256(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
