import { listenOnce } from '../event';
import type { IdleValue } from './idle-value';

//
// 快速生成一个di proxy对象，用于di中的延迟初始化能力
// 依赖idleValue容器
//
export function makeProxy<T>(valueWrapper: IdleValue<T>, ctor: unknown) {
  const wrapper: Record<PropertyKey, unknown> = Object.create(null);
  const result = new Proxy(wrapper, {
    get(target, key): unknown {
      if (key in target) {
        return target[key];
      }

      const obj = valueWrapper.value as Record<PropertyKey, unknown>;
      let prop = obj[key];
      if (typeof prop !== 'function') {
        return prop;
      }
      prop = prop.bind(obj);
      target[key] = prop;
      return prop;
    },
    set(_target, p, value: unknown): boolean {
      const obj = valueWrapper.value as Record<PropertyKey, unknown>;
      obj[p] = value;
      return true;
    },
  }) as T;
  wrapper.__originClass__ = ctor;
  listenOnce(valueWrapper.onExecutor)(() => {
    wrapper.__origin__ = valueWrapper.value;
  });
  return result as T;
}
