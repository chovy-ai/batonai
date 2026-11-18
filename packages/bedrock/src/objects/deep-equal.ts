import { assert } from '../assert';

function equalsInternal(lhs: any, rhs: any, seen: Set<any>): boolean {
  if (lhs === rhs) {
    return true;
  }
  if (lhs === null || lhs === undefined || rhs === null || rhs === undefined) {
    return false;
  }
  if (typeof lhs !== typeof rhs) {
    return false;
  }
  if (typeof lhs !== 'object') {
    return false;
  }
  assert(!seen.has(lhs), 'arguments object has circular.');
  seen.add(lhs);
  if (Array.isArray(lhs) !== Array.isArray(rhs)) {
    return false;
  }

  if (Array.isArray(lhs)) {
    if (lhs.length !== rhs.length) {
      return false;
    }
    for (let i = 0; i < lhs.length; i++) {
      if (!equalsInternal(lhs[i], rhs[i], seen)) {
        return false;
      }
    }
  } else {
    const lhsKeys: string[] = Object.keys(lhs);
    lhsKeys.sort();

    const rhsKeys: string[] = Object.keys(rhs);
    rhsKeys.sort();

    if (!equalsInternal(lhsKeys, rhsKeys, seen)) {
      return false;
    }
    // eslint-disable-next-line @typescript-eslint/prefer-for-of
    for (let i = 0; i < lhsKeys.length; i++) {
      if (!equalsInternal(lhs[lhsKeys[i]!], rhs[lhsKeys[i]!], seen)) {
        return false;
      }
    }
  }
  seen.delete(lhs);
  return true;
}

/**
 * 提供对象的深度对比是否相等
 *
 * 目前支持的是js中的基础类型，如果需要支持一些高级类型，请联系基建侧同学。
 * 注意：对象内部出现循环依赖时，会throw error
 */
export function deepEqual(lhs: any, rhs: any): boolean {
  return equalsInternal(lhs, rhs, new Set());
}
