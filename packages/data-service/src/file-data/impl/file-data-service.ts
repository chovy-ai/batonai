import { Disposable } from '@batonai/bedrock/dispose';
import { IDaemonTransportService } from '@batonai/infra';
import { FileService } from '@batonai/proto/daemon/v1/file';
import { parse, required } from '../../common/daemon-response';
import { fileRefSchema, mapFile } from '../../common/file-ref';
import type { FileUploadOptions, IFileDataService } from '../file-data.interface';

export class FileDataService extends Disposable implements IFileDataService {
  static readonly deps = [IDaemonTransportService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(private readonly transport: IDaemonTransportService) {
    super();
  }

  async upload(blob: Blob, { name, mimeType, onProgress, signal }: FileUploadOptions) {
    const result = await this.transport.upload('/files', blob, {
      headers: {
        'Content-Type': mimeType || 'application/octet-stream',
        'X-File-Name': encodeURIComponent(name),
      },
      onProgress,
      signal,
    });
    return parse(fileRefSchema, result);
  }

  async importFile(path: string) {
    const client = await this.transport.createClient(FileService);
    return mapFile(required(await client.importFile({ path })).file);
  }

  fileUrl(fileId: string): string {
    return this.transport.resourceUrl(`/files/${encodeURIComponent(fileId)}`);
  }
}
