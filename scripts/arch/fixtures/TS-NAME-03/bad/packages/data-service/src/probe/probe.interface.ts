/** Serves the probe. */
export interface IProbeService extends BrandedService {}
export const IProbeService = createServiceId<IProbeService>()('probeService');
