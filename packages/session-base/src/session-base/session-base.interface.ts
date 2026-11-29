import { type BrandedService, createServiceId } from '@batonai/bedrock/di';

export interface ISessionBaseModel {
  readonly ready: boolean;
}

/** Owns independent session instances. Opening starts source synchronization; releasing all holds suspends it, and destroying releases retained state. */
export interface ISessionBaseService extends BrandedService {
  readonly model: ISessionBaseModel;
}
export const ISessionBaseService = createServiceId<ISessionBaseService>()('sessionBaseService');
