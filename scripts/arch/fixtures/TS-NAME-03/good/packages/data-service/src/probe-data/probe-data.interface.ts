/** Serves the probe. */
export interface IProbeDataService extends BrandedService {}
export const IProbeDataService = createServiceId<IProbeDataService>()('probeDataService');
