import { requireNonNil } from '../assert';
import { createServiceId } from './base';
import { SyncDescriptor } from './descriptor';
import { getService, InstantiationService } from './instantiation-service';
import { IInstantiationService } from './instantiation-service.interface';
import { ServiceRegistry } from './service-registry';

let serviceRegistry: ServiceRegistry<string>;

const IA = createServiceId<A>()('a');
const IB = createServiceId<B>()('b');
const IC = createServiceId<C>()('c');
const IX = createServiceId<X>()('x');
const IY = createServiceId<Y>()('y');

class Y {
  _serviceBrand: undefined;
  name = 'Y';
}

class X {
  _serviceBrand: undefined;
  name = 'X';
  y: Y;

  static readonly deps = [IY] as const;
  constructor(y: Y) {
    this.y = y;
  }
}

class C {
  _serviceBrand: undefined;
  name = 'C';
  x: X;

  static readonly deps = [IX] as const;
  constructor(x: X) {
    this.x = x;
  }
}

class B {
  _serviceBrand: undefined;
  name = 'B';
  c: C;

  static readonly deps = [IC] as const;
  constructor(c: C) {
    this.c = c;
  }
}

class A {
  _serviceBrand: undefined;
  name = 'A';
  b: B;
  x: X;

  static readonly deps = [IB, IX] as const;
  constructor(b: B, x: X) {
    this.b = b;
    this.x = x;
  }
}

describe('createInstance fail', () => {
  beforeEach(() => {
    serviceRegistry = new ServiceRegistry<string>();
  });

  // 出现重复创建服务
  // Bar -> Foo
  // 当时Foo在创建过程中，动态的创建了Bar
  it('repeat', () => {
    const IFoo = createServiceId<Foo>()('foo');
    const IBar = createServiceId<Bar>()('bar');

    interface IFoo {
      _serviceBrand: undefined;
      name: string;
    }

    class Bar {
      _serviceBrand: undefined;
      name = 'Bar';
      foo: IFoo;

      static readonly deps = [IFoo] as const;
      constructor(foo: IFoo) {
        this.foo = foo;
      }
    }
    serviceRegistry.register(IBar, Bar);

    class Foo implements IFoo {
      _serviceBrand: undefined;
      name = 'Foo';
      instantiationService: IInstantiationService;

      static readonly deps = [IInstantiationService] as const;
      constructor(instantiationService: IInstantiationService) {
        this.instantiationService = instantiationService;
        instantiationService.createInstance(Bar);
      }
    }
    serviceRegistry.register(IFoo, Foo);

    const instantiationService = new InstantiationService(serviceRegistry.makeCollection());

    expect(() => {
      instantiationService.createInstance(Bar);
    }).toThrow(`illegal state - RECURSIVELY instantiating service 'foo'`);
  });

  // 服务创建过程中出现环
  // Bar -> Foo -> Bar
  it('has cyclicDependency', () => {
    const IFoo = createServiceId<Foo>()('foo');
    const IBar = createServiceId<Bar>()('bar');

    interface IFoo {
      _serviceBrand: undefined;
      name: string;
    }

    interface IBar {
      _serviceBrand: undefined;
      name: string;
    }

    class Foo implements IFoo {
      _serviceBrand: undefined;
      name = 'Foo';
      bar: IBar;

      static readonly deps = [IBar] as const;
      constructor(bar: IBar) {
        this.bar = bar;
      }
    }
    serviceRegistry.register(IFoo, Foo);

    class Bar implements IBar {
      _serviceBrand: undefined;
      name = 'Bar';
      foo: IFoo;

      static readonly deps = [IFoo] as const;
      constructor(foo: IFoo) {
        this.foo = foo;
      }
    }
    serviceRegistry.register(IBar, Bar);

    const instantiationService = new InstantiationService(serviceRegistry.makeCollection());
    expect(() => {
      instantiationService.createInstance(Bar);
    }).toThrow('foo -> bar -> foo');
  });

  // 依赖的服务没有注册
  it('service unregister', () => {
    serviceRegistry.register(IX, X);

    const instantiationService = new InstantiationService(serviceRegistry.makeCollection());
    expect(() => {
      instantiationService.createInstance(X);
    }).toThrow('[createInstance] X depends on UNKNOWN service y.');
  });
});

describe('createInstance success1', () => {
  beforeEach(() => {
    serviceRegistry = new ServiceRegistry<string>();
  });

  // 没有依赖
  it('no dependency', () => {
    serviceRegistry.register(IY, Y);
    const instantiationService = new InstantiationService(serviceRegistry.makeCollection());
    let y: undefined | Y;
    expect(() => {
      y = instantiationService.createInstance(Y);
    }).not.toThrow('Cannot register a disposable on itself.');
    expect(y).not.toBeUndefined();
    expect(requireNonNil(y).name).toBe('Y');
  });
});

describe('createInstance success2', () => {
  beforeEach(() => {
    serviceRegistry = new ServiceRegistry<string>();
  });

  // 存在依赖
  // X -> Y
  it('has dependency', () => {
    serviceRegistry.register(IX, X);
    serviceRegistry.register(IY, Y);

    const instantiationService = new InstantiationService(serviceRegistry.makeCollection());
    let x: undefined | X;
    expect(() => {
      x = instantiationService.createInstance(X);
    }).not.toThrow('Cannot register a disposable on itself.');
    expect(x).not.toBeUndefined();
    expect(requireNonNil(x).name).toBe('X');
    expect(requireNonNil(x).y.name).toBe('Y');
  });

  // 较为复杂的依赖情况
  // A -> B -> C -> X -> Y
  // A -> X -> Y
  it('has dependency2', () => {
    serviceRegistry.register(IA, A);
    serviceRegistry.register(IB, B);
    serviceRegistry.register(IC, C);
    serviceRegistry.register(IX, X);
    serviceRegistry.register(IY, Y);

    const instantiationService = new InstantiationService(serviceRegistry.makeCollection());
    let a: undefined | A;
    expect(() => {
      a = instantiationService.createInstance(A);
    }).not.toThrowError();
    expect(a).not.toBeUndefined();
    expect(requireNonNil(a).name).toBe('A');
    expect(requireNonNil(a).b.name).toBe('B');
    expect(requireNonNil(a).b.c.name).toBe('C');
    expect(requireNonNil(a).b.c.x.name).toBe('X');
    expect(requireNonNil(a).b.c.x.y.name).toBe('Y');
    expect(requireNonNil(a).x.name).toBe('X');
    expect(requireNonNil(a).x.y.name).toBe('Y');
  });

  // 底层依赖了上层
  // J(child) -> B(parent)
  it('has dependency3', () => {
    serviceRegistry.register(IY, Y);
    const instantiationService = new InstantiationService(serviceRegistry.makeCollection());

    const IJ = createServiceId<J>()('j');

    class J {
      _serviceBrand: undefined;
      name = 'J';
      y: Y;

      static readonly deps = [IY] as const;
      constructor(y: Y) {
        this.y = y;
      }
    }
    const childRegister = new ServiceRegistry<string>();
    childRegister.register(IJ, J);
    const childInstantiationService = instantiationService.createChild(
      childRegister.makeCollection(),
    );
    let j: undefined | J;
    expect(() => {
      j = childInstantiationService.createInstance(J);
    }).not.toThrowError();
    expect(j).not.toBeUndefined();
    expect(requireNonNil(j).name).toBe('J');
    expect(requireNonNil(j).y.name).toBe('Y');
  });
});

describe('createInstance success3', () => {
  beforeEach(() => {
    serviceRegistry = new ServiceRegistry<string>();
  });

  // 支持静态参数，动态参数，注入的服务参数
  it('arguments', () => {
    class Foo {
      _serviceBrand: undefined;
      name = 'Foo';
    }
    const IFoo = createServiceId<Foo>()('foo');
    serviceRegistry.register(IFoo, Foo);

    class Bar {
      _serviceBrand: undefined;
      name = 'Bar';
      foo: Foo;
      a1: number;
      a2: string;

      static readonly deps = [IFoo] as const;
      constructor(a1: number, a2: string, foo: Foo) {
        this.a1 = a1;
        this.a2 = a2;
        this.foo = foo;
      }
    }
    const IBar = createServiceId<Bar>()('bar');
    const descriptor = new SyncDescriptor(Bar, [100]);
    // @ts-expect-error Deliberately register an incomplete descriptor to exercise the low-level createInstance path.
    serviceRegistry.register(IBar, descriptor);

    const instantiationService = new InstantiationService(serviceRegistry.makeCollection());
    let bar: undefined | Bar;
    expect(() => {
      bar = instantiationService.createInstance(descriptor, '123');
    }).not.toThrow('Cannot register a disposable on itself.');
    expect(bar).not.toBeUndefined();
    expect(requireNonNil(bar).foo.name).toBe('Foo');
    expect(requireNonNil(bar).a1).toBe(100);
    expect(requireNonNil(bar).a2).toBe('123');
  });
});

describe('get service success', () => {
  beforeEach(() => {
    serviceRegistry = new ServiceRegistry<string>();
  });

  it('get', () => {
    const IFoo = createServiceId<Foo>()('foo');
    const IBar = createServiceId<Bar>()('bar');

    interface IFoo {
      _serviceBrand: undefined;
      name: string;
    }

    class Bar {
      _serviceBrand: undefined;
      name = 'Bar';
      foo: IFoo;

      static readonly deps = [IFoo] as const;
      constructor(foo: IFoo) {
        this.foo = foo;
      }
    }
    serviceRegistry.register(IBar, Bar);

    class Foo implements IFoo {
      _serviceBrand: undefined;
      name = 'Foo';
    }
    const foo = new Foo();
    serviceRegistry.registerInstance(IFoo, foo);

    const instantiationService = new InstantiationService(serviceRegistry.makeCollection());
    expect(getService(instantiationService, IBar)).not.toBeUndefined();
    expect(getService(instantiationService, IFoo)).toBe(foo);
  });
});
