import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
export interface IProtocolService extends BrandedService {
  registerScheme(): void;
  install(): void;
}
export const IProtocolService = createServiceId<IProtocolService>()('protocolService');
