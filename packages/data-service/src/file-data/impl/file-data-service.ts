import { Disposable } from '@batonai/bedrock/dispose';
import { DaemonRequestError, IDaemonTransportService, StatusCode } from '@batonai/infra';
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

  async readFile(fileId: string, signal: AbortSignal): Promise<Blob> {
    const blob = await this.transport.readResource(`/files/${encodeURIComponent(fileId)}`, signal);
    if (blob.size > 25 * 1024 * 1024) {
      throw new DaemonRequestError(StatusCode.fileTooLarge, '文件超过预览大小限制');
    }
    return blob;
  }

  async readImage(fileId: string, signal: AbortSignal): Promise<Blob> {
    const blob = await this.readFile(fileId, signal);
    if (!/^image\/(?:png|apng|jpeg|gif|webp|avif|bmp|x-icon)$/.test(blob.type)) {
      throw new DaemonRequestError(StatusCode.fileImageRequired, '无法预览这种图片格式');
    }
    return blob;
  }

  fileUrl(fileId: string): string {
    return this.transport.resourceUrl(`/files/${encodeURIComponent(fileId)}`);
  }
}
