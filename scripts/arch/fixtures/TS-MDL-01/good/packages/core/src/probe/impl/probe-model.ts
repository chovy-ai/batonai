export class ProbeModel implements IProbeModel {
  value = 1;
  constructor() { makeAutoObservable(this); }
  get updated() { return this.value + 1; }
}
