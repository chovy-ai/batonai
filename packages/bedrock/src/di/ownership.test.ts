import { createServiceId } from './base';
import { getService, InstantiationService } from './instantiation-service';
import { ServiceRegistry } from './service-registry';

interface Settings {
  readonly _serviceBrand: undefined;
  readonly value: string;
}
interface Reader {
  readonly _serviceBrand: undefined;
  read(): string;
}
const ISettings = createServiceId<Settings>()('settings');
const IReader = createServiceId<Reader>()('reader');
class SettingsReader implements Reader {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [ISettings] as const;
  constructor(private readonly settings: Settings) {}
  read() {
    return this.settings.value;
  }
}
it('creates parent singletons with parent dependencies even when first requested by a child', () => {
  const parent = new InstantiationService(
    new ServiceRegistry()
      .registerInstance(ISettings, { _serviceBrand: undefined, value: 'parent' })
      .register(IReader, SettingsReader),
  );
  const child = parent.createChild(
    parent
      .childRegistry()
      .registerInstance(ISettings, { _serviceBrand: undefined, value: 'child' }),
  );
  expect(getService(child, IReader).read()).toBe('parent');
  expect(getService(parent, IReader)).toBe(getService(child, IReader));
  expect(getService(child, ISettings).value).toBe('child');
  parent.dispose();
});
it('rejects duplicate runtime names when types are bypassed by JavaScript callers', () => {
  const registry = new ServiceRegistry();
  registry.registerInstance(ISettings, { _serviceBrand: undefined, value: 'first' });
  expect(() =>
    registry.registerInstance(createServiceId<Settings>()('settings'), {
      _serviceBrand: undefined,
      value: 'second',
    }),
  ).toThrow('duplicate register');
});
