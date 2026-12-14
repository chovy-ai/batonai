import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

/** Reads and replaces origin-local application values synchronously. Browser storage errors reach the caller. */
export interface IAppStorageService extends BrandedService {
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
}
export const IAppStorageService = createServiceId<IAppStorageService>()('appStorageService');
