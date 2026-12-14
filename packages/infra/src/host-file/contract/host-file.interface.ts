import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

/** Opens the host's directory picker and resolves paths for files provided by the host. */
export interface IHostFileService extends BrandedService {
  chooseDirectory(): Promise<string | undefined>;
  chooseWorkspaceResource(kind: 'file' | 'directory'): Promise<string | undefined>;
  /** Opens an existing local directory in Cursor. Invalid paths and launch failures reject. */
  openDirectoryInEditor(path: string): Promise<void>;
  getPathForFile(file: File): string | undefined;
}
export const IHostFileService = createServiceId<IHostFileService>()('hostFileService');
