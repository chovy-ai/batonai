/** Provides a flag read by the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
