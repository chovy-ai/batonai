import type { ServiceIdentifier } from './base';
import type { ServiceDescriptor } from './descriptor';
import type { ServiceOwnershipCollection } from './service-ownership-collection';
//
// 服务的集合
// key 服务ID
// value 服务的描述符或者是实例
//
export type IServiceCollection = {
  entries?: [ServiceIdentifier<unknown>, unknown][];
  ownership?: ServiceOwnershipCollection;
};

export class ServiceCollection {
  private readonly _entries = new Map<ServiceIdentifier<unknown>, unknown>();
  private readonly _ownership: ServiceOwnershipCollection | undefined;

  static readonly deps = [] as const;
  constructor(options?: IServiceCollection) {
    for (const [id, service] of options?.entries || []) {
      this.set(id, service);
    }
    if (options?.ownership) {
      this._ownership = options.ownership;
    }
  }

  get entries() {
    return this._entries;
  }

  get ownerships() {
    return this._ownership?.entries;
  }

  set<T>(id: ServiceIdentifier<T>, instanceOrDescriptor: T | ServiceDescriptor<T>) {
    this._entries.set(id, instanceOrDescriptor);
  }

  has(id: ServiceIdentifier<unknown>): boolean {
    return this._entries.has(id);
  }

  get<T>(id: ServiceIdentifier<T>): T | ServiceDescriptor<T> | undefined {
    // set pairs each identifier with its contract or a descriptor producing that contract.
    return this._entries.get(id) as T | ServiceDescriptor<T> | undefined;
  }
}
