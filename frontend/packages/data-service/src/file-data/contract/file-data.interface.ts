import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { FileRef } from '../../agent-conversation-data/contract/agent-conversation-data.interface';

export interface FileUploadOptions {
  readonly name: string;
  readonly mimeType: string;
  readonly onProgress?: (fraction: number) => void;
  readonly signal?: AbortSignal;
}

/** Stores files through the daemon and resolves renderer URLs for the stored content. */
export interface IFileDataService extends BrandedService {
  upload(blob: Blob, options: FileUploadOptions): Promise<FileRef>;
  importFile(path: string, signal?: AbortSignal): Promise<FileRef>;
  fileUrl(fileId: string): string;
  readFile(fileId: string, signal: AbortSignal): Promise<Blob>;
  readImage(fileId: string, signal: AbortSignal): Promise<Blob>;
}

export const IFileDataService = createServiceId<IFileDataService>()('fileDataService');
