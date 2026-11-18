export class ProbeModel implements IProbeModel {
  value = 1;
  constructor() {}
  clear() {}
  set updated(value: number) { this.value = value; }
}
