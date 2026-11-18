import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
export interface IIpcService extends BrandedService {
  register(): void;
  dispose(): void;
}
export const IIpcService = createServiceId<IIpcService>()('ipcService');
