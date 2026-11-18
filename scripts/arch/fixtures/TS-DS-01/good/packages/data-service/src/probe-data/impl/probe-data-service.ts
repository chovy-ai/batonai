export class ProbeDataService extends Disposable implements IProbeDataService {
  static readonly deps = [] as const;
  declare readonly _serviceBrand: undefined;
  constructor(private readonly source: Source) {
    super();
  }
}
