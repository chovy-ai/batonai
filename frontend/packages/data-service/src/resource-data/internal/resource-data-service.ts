import { Disposable } from '@batonai/bedrock/dispose';
import { ICloudTransportService } from '@batonai/infra';
import {
  BatchGetResourcesResponseSchema,
  CompleteUploadResponseSchema,
  CreateUploadResponseSchema,
  GetUploadResponseSchema,
  type PresignedRequest,
  SignUploadPartsResponseSchema,
  type Upload,
} from '@batonai/proto/resource/v1';
import type { Attachment } from '../../common/session-types';
import {
  attachmentNamespace,
  type IResourceDataService,
  ResourceDataError,
  type ResourceUploadOptions,
} from '../contract/resource-data.interface';
import { parseReply, resourceFields, sha256 } from './resource-data-mapper';

/** Parts signed per request; signatures expire, so parts are signed shortly before use. */
const signBatch = 8;

export class ResourceDataService extends Disposable implements IResourceDataService {
  static readonly deps = [ICloudTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly cloud: ICloudTransportService) {
    super();
  }

  get available(): boolean {
    return this.cloud.configured;
  }

  async upload(blob: Blob, options: ResourceUploadOptions): Promise<Attachment> {
    const { name, mimeType, onProgress, signal } = options;
    const created = parseReply(
      CreateUploadResponseSchema,
      await this.cloud.request(
        'POST',
        '/v1/uploads',
        {
          namespace: attachmentNamespace,
          name,
          [resourceFields.mimeType]: mimeType,
          size: String(blob.size),
          sha256: await sha256(blob),
          visibility: 'private',
        },
        signal,
      ),
    );
    const attachment = (resourceId: string): Attachment => ({
      resourceId,
      name,
      mimeType,
      size: blob.size,
    });
    if (created.instant && created.resource) {
      onProgress?.(1);
      return attachment(created.resource.id);
    }
    const upload = created.upload;
    if (!upload) {
      throw new ResourceDataError('invalid-response');
    }
    if (upload.multipart) {
      await this.putParts(blob, upload, created.resumed, options);
    } else {
      const put = required(created.put);
      await this.cloud.put(put.url, blob, { headers: put.headers, onProgress, signal });
    }
    const completed = parseReply(
      CompleteUploadResponseSchema,
      await this.cloud.request(
        'POST',
        `/v1/uploads/${encodeURIComponent(upload.id)}/complete`,
        {},
        signal,
      ),
    );
    return attachment(required(completed.resource).id);
  }

  async accessUrls(resourceIds: readonly string[], signal?: AbortSignal) {
    const urls = new Map<string, string>();
    if (resourceIds.length === 0) {
      return urls;
    }
    const { resources } = parseReply(
      BatchGetResourcesResponseSchema,
      await this.cloud.request(
        'POST',
        '/v1/resources/batch-get',
        { [resourceFields.resourceIds]: [...new Set(resourceIds)] },
        signal,
      ),
    );
    for (const resource of resources) {
      if (resource.accessUrl) {
        urls.set(resource.id, resource.accessUrl);
      }
    }
    return urls;
  }

  /** Uploads the parts object storage does not hold yet, in order, signing a few at a time. */
  private async putParts(
    blob: Blob,
    upload: Upload,
    resumed: boolean,
    { onProgress, signal }: ResourceUploadOptions,
  ): Promise<void> {
    const partSize = Number(upload.partSize);
    if (!(partSize > 0) || upload.totalParts <= 0) {
      throw new ResourceDataError('invalid-response');
    }
    const path = `/v1/uploads/${encodeURIComponent(upload.id)}`;
    const stored = new Set<number>();
    if (resumed) {
      const { uploadedParts } = parseReply(
        GetUploadResponseSchema,
        await this.cloud.request('GET', path, undefined, signal),
      );
      for (const part of uploadedParts) {
        stored.add(part.partNumber);
      }
    }
    const missing: number[] = [];
    for (let part = 1; part <= upload.totalParts; part++) {
      if (!stored.has(part)) {
        missing.push(part);
      }
    }
    const partBytes = (part: number) => blob.slice((part - 1) * partSize, part * partSize);
    let done = blob.size - missing.reduce((sum, part) => sum + partBytes(part).size, 0);
    onProgress?.(blob.size ? done / blob.size : 1);
    for (let start = 0; start < missing.length; start += signBatch) {
      const { parts } = parseReply(
        SignUploadPartsResponseSchema,
        await this.cloud.request(
          'POST',
          `${path}/parts`,
          { [resourceFields.partNumbers]: missing.slice(start, start + signBatch) },
          signal,
        ),
      );
      for (const part of parts) {
        const body = partBytes(part.partNumber);
        const put: PresignedRequest = required(part.put);
        await this.cloud.put(put.url, body, {
          headers: put.headers,
          signal,
          onProgress: (fraction) => onProgress?.((done + fraction * body.size) / blob.size),
        });
        done += body.size;
      }
    }
  }
}

function required<Value>(value: Value | undefined): Value {
  if (value === undefined) {
    throw new ResourceDataError('invalid-response');
  }
  return value;
}
