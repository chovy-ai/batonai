import { Disposable } from '@batonai/bedrock/dispose';
import { defineMessages } from '@batonai/bedrock/i18n';
import { DaemonRequestError, IDaemonTransportService, StatusCode } from '@batonai/infra';
import { FileService } from '@batonai/proto/daemon/v1/file';
import { parse, required } from '../../common/daemon-response';
import { fileRefSchema, mapFile } from '../../common/file-ref';
import type { FileUploadOptions, IFileDataService } from '../contract/file-data.interface';

const fileDataMessages = defineMessages('dataService.file', {
  'zh-CN': {
    tooLarge: '文件过大，暂不支持预览',
    unsupportedImage: '暂不支持预览此图片格式',
  },
  'en-US': {
    tooLarge: 'File is too large to preview',
    unsupportedImage: 'This image format is not supported for preview',
  },
});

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

  async importFile(path: string, signal?: AbortSignal) {
    const client = await this.transport.createClient(FileService);
    return mapFile(required(await client.importFile({ path }, { signal })).file);
  }

  async readFile(fileId: string, signal: AbortSignal): Promise<Blob> {
    const blob = await this.transport.readResource(`/files/${encodeURIComponent(fileId)}`, signal);
    if (blob.size > 25 * 1024 * 1024) {
      throw new DaemonRequestError(StatusCode.fileTooLarge, fileDataMessages.t('tooLarge'));
    }
    return blob;
  }

  async readImage(fileId: string, signal: AbortSignal): Promise<Blob> {
    const blob = await this.readFile(fileId, signal);
    if (!/^image\/(?:png|apng|jpeg|gif|webp|avif|bmp|x-icon)$/.test(blob.type)) {
      throw new DaemonRequestError(
        StatusCode.fileImageRequired,
        fileDataMessages.t('unsupportedImage'),
      );
    }
    return blob;
  }

  fileUrl(fileId: string): string {
    return this.transport.resourceUrl(`/files/${encodeURIComponent(fileId)}`);
  }
}
