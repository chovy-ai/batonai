/** Serves probe data. */
export interface IProbeDataService extends BrandedService {}
export const IProbeDataService = createServiceId<IProbeDataService>()('probeDataService');
