import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
export interface IWindowService extends BrandedService {
  create(): Promise<void>;
  focus(): void;
}
export const IWindowService = createServiceId<IWindowService>()('windowService');
