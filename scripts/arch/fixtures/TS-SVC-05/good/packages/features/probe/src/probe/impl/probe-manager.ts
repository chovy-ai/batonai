export class ProbeManager extends Disposable {
  static readonly deps = [] as const;
  override dispose(): void { close(); super.dispose(); }
}
