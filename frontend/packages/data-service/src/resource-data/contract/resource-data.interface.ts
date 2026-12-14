import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { Attachment } from '../../common/session-types';

/** The cloud answered with a payload this client cannot read. */
export class ResourceDataError extends Error {
  constructor(
    readonly kind: 'invalid-response',
    options?: ErrorOptions,
  ) {
    super('Invalid cloud resource response', options);
    this.name = 'ResourceDataError';
  }
}

export interface ResourceUploadOptions {
  readonly name: string;
  readonly mimeType: string;
  readonly onProgress?: (fraction: number) => void;
  readonly signal?: AbortSignal;
}

/** Resources of message attachments live in this namespace of the cloud resource module. */
export const attachmentNamespace = 'agent';

/**
 * Uploads message attachments to the cloud resource module and signs downloads of them.
 * `upload` hashes the blob, reuses content the cloud already has, otherwise uploads it directly
 * to object storage (in parts, resuming parts already stored, when the cloud asks for parts) and
 * returns the attachment with the caller's name and type. Cloud failures reject with
 * CloudRequestError; unreadable replies reject with ResourceDataError. Calls are independent.
 */
export interface IResourceDataService extends BrandedService {
  /** False when the build has no cloud server; uploads then reject. */
  readonly available: boolean;
  upload(blob: Blob, options: ResourceUploadOptions): Promise<Attachment>;
  /** Short-lived download URLs by resource ID; IDs the cloud does not know are absent. */
  accessUrls(resourceIds: readonly string[], signal?: AbortSignal): Promise<Map<string, string>>;
}
export const IResourceDataService = createServiceId<IResourceDataService>()('resourceDataService');
