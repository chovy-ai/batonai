export class ProbeManager extends Disposable {
  static readonly deps = [] as const;
  constructor(instantiation: IInstantiationService) {
    super();
    this._register(instantiation.createInstance(OtherManager, true));
  }
}
