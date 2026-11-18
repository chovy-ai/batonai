import {
  type BrandedService,
  createServiceId,
  defineModule,
  InstantiationService,
  ServiceRegistry,
  SyncDescriptor,
} from '../src/di/index.common';

interface Log extends BrandedService {
  log(message: string): void;
}
interface Clock extends BrandedService {
  now(): number;
}
const ILog = createServiceId<Log>()('log');
const IClock = createServiceId<Clock>()('clock');
class Logger implements Log {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [] as const;
  log(_message: string) {}
}
class Timer implements Clock {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [ILog] as const;
  constructor(readonly logger: Log) {}
  now() {
    return 1;
  }
}
const complete = new ServiceRegistry().register(ILog, Logger).register(IClock, Timer);
new InstantiationService(complete).invokeFunction((a) => a.get(IClock));
// @ts-expect-error Missing log dependency.
new ServiceRegistry().register(IClock, Timer);
// @ts-expect-error A logger does not implement Clock.
new ServiceRegistry().register(IClock, Logger);
// @ts-expect-error Descriptors preserve the implementation's result type.
new ServiceRegistry().register(IClock, new SyncDescriptor(Logger));
// @ts-expect-error Descriptors also preserve missing dependencies.
new ServiceRegistry().register(IClock, new SyncDescriptor(Timer));
// @ts-expect-error Duplicate names are rejected even if the identifier is a different object.
complete.register(createServiceId<Log>()('log'), Logger);
class IncorrectTimer implements Clock {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [ILog] as const;
  constructor(readonly clock: Clock) {}
  now() {
    return 2;
  }
}
// @ts-expect-error Dependency contract differs from the constructor parameter.
new ServiceRegistry().register(ILog, Logger).register(IClock, IncorrectTimer);
class DerivedTimer extends Timer {
  constructor(readonly clock: Clock) {
    super({ _serviceBrand: undefined, log() {} });
  }
}
// @ts-expect-error An inherited deps tuple does not match the new constructor.
new ServiceRegistry().register(ILog, Logger).register(IClock, DerivedTimer);
class NamedTimer implements Clock {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [ILog] as const;
  constructor(
    readonly label: string,
    readonly logger: Log,
  ) {}
  now() {
    return 3;
  }
}
const root = new InstantiationService(new ServiceRegistry().register(ILog, Logger));
root.createInstance(NamedTimer, 'session');
// @ts-expect-error Static arguments are inferred from the constructor.
root.createInstance(NamedTimer, 1);
const childRegistry = root.childRegistry().register(IClock, Timer);
root.createChild(childRegistry);
class ChildDependentLogger implements Log {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [IClock] as const;
  constructor(readonly clock: Clock) {}
  log(_message: string) {}
}
// @ts-expect-error Parent registration cannot depend on a child-only Clock.
new ServiceRegistry().register(ILog, ChildDependentLogger);
const moduleRegistration = defineModule((r: ServiceRegistry<'instantiation' | 'log'>) =>
  r.register(IClock, Timer),
);
moduleRegistration(new ServiceRegistry().register(ILog, Logger));
// @ts-expect-error The module requires a logger from its caller.
moduleRegistration(new ServiceRegistry());
const withArgs = new ServiceRegistry()
  .register(ILog, Logger)
  .registerWithArgs(IClock, NamedTimer, ['named']);
// @ts-expect-error registerWithArgs validates static arguments.
new ServiceRegistry().register(ILog, Logger).registerWithArgs(IClock, NamedTimer, [1]);
void withArgs;
// @ts-expect-error Singleton registration needs its non-service static arguments.
new ServiceRegistry().register(ILog, Logger).register(IClock, NamedTimer);
// @ts-expect-error A descriptor's static arguments must match the constructor.
new SyncDescriptor(NamedTimer, [42]);
const partial = new SyncDescriptor(NamedTimer);
root.createInstance(partial, 'named');
// @ts-expect-error A partial descriptor still needs the correct remaining arguments.
root.createInstance(partial, 42);
// @ts-expect-error Incomplete descriptors cannot be registered as singletons.
new ServiceRegistry().register(ILog, Logger).register(IClock, partial);
// @ts-expect-error Calling a registration module twice duplicates its provided services.
moduleRegistration(moduleRegistration(new ServiceRegistry().register(ILog, Logger)));

class WidenedTimer implements Clock {
  declare readonly _serviceBrand: undefined;
  static readonly deps = [ILog];
  constructor(readonly logger: Log) {}
  now() {
    return 4;
  }
}
const readyForWidened = new ServiceRegistry().register(ILog, Logger);
const argumentsForWidened: [Log] = [{ _serviceBrand: undefined, log() {} }];
// @ts-expect-error Dependencies must retain their tuple shape, including registerWithArgs.
readyForWidened.registerWithArgs(IClock, WidenedTimer, argumentsForWidened);
