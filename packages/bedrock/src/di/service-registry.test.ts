import { requireNonNil } from '../assert';
import { createServiceId } from './base';
import { SyncDescriptor } from './descriptor';
import { ServiceOwnership } from './service-ownership-collection';
import { InstantiationType, ServiceRegistry } from './service-registry';

class Foo {
  _serviceBrand: undefined;
}
class Bar {
  _serviceBrand: undefined;
  option1: number;
  option2: string;

  static readonly deps = [] as const;
  constructor(option1: number, option2: string) {
    this.option1 = option1;
    this.option2 = option2;
  }
}

class Test {
  _serviceBrand: undefined;
}

class ReferenceTest {
  _serviceBrand: undefined;
}

const IFoo = createServiceId<Foo>()('foo');
const IBar = createServiceId<Bar>()('bar');
const ITest = createServiceId<Test>()('test');
const IReferenceTest = createServiceId<ReferenceTest>()('reference-test');

describe('registry', () => {
  it('register success', () => {
    const serviceRegistry = new ServiceRegistry<string>();
    serviceRegistry.register(IFoo, Foo, InstantiationType.Eager);
    serviceRegistry.register(IBar, new SyncDescriptor(Bar, [100, 'Hello'], true));
    serviceRegistry.registerInstance(ITest, new Test());

    expect(serviceRegistry.registry.length).toBe(3);

    expect(requireNonNil(serviceRegistry.registry[0])[0]).toBe(IFoo);
    expect(requireNonNil(serviceRegistry.registry[0])[1] instanceof SyncDescriptor).toBeTruthy();
    expect((requireNonNil(serviceRegistry.registry[0])[1] as SyncDescriptor<typeof Foo>).ctor).toBe(
      Foo,
    );
    expect(
      (requireNonNil(serviceRegistry.registry[0])[1] as SyncDescriptor<typeof Foo>).staticArguments
        .length,
    ).toBe(0);
    expect(
      (requireNonNil(serviceRegistry.registry[0])[1] as SyncDescriptor<typeof Foo>)
        .supportsDelayedInstantiation,
    ).toBe(false);

    expect(requireNonNil(serviceRegistry.registry[1])[0]).toBe(IBar);
    expect(requireNonNil(serviceRegistry.registry[1])[1] instanceof SyncDescriptor).toBeTruthy();
    expect(
      (
        requireNonNil(serviceRegistry.registry[1])[1] as SyncDescriptor<
          typeof Bar,
          [number, string]
        >
      ).ctor,
    ).toBe(Bar);
    expect(
      (
        requireNonNil(serviceRegistry.registry[1])[1] as SyncDescriptor<
          typeof Bar,
          [number, string]
        >
      ).staticArguments.length,
    ).toBe(2);
    expect(
      (
        requireNonNil(serviceRegistry.registry[1])[1] as SyncDescriptor<
          typeof Bar,
          [number, string]
        >
      ).staticArguments[0],
    ).toBe(100);
    expect(
      (
        requireNonNil(serviceRegistry.registry[1])[1] as SyncDescriptor<
          typeof Bar,
          [number, string]
        >
      ).staticArguments[1],
    ).toBe('Hello');
    expect(
      (
        requireNonNil(serviceRegistry.registry[1])[1] as SyncDescriptor<
          typeof Bar,
          [number, string]
        >
      ).supportsDelayedInstantiation,
    ).toBe(true);

    expect(requireNonNil(serviceRegistry.registry[2])[0]).toBe(ITest);
    expect(requireNonNil(serviceRegistry.registry[2])[1] instanceof Test).toBeTruthy();
    expect(requireNonNil(serviceRegistry.makeCollection().ownerships).get(ITest)).toBe(
      ServiceOwnership.Owned,
    );

    serviceRegistry.registerInstance(IReferenceTest, new ReferenceTest(), {
      ownership: ServiceOwnership.Reference,
    });
    expect(requireNonNil(serviceRegistry.registry[3])[0]).toBe(IReferenceTest);
    expect(requireNonNil(serviceRegistry.makeCollection().ownerships).get(IReferenceTest)).toBe(
      ServiceOwnership.Reference,
    );
  });
});
