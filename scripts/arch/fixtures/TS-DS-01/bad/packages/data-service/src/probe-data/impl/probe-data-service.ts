export class ProbeDataService extends Disposable implements IProbeDataService {
  static readonly deps = [] as const;
  cache = new Map();
}
