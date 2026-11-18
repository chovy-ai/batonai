import { assert } from '../assert';

function equalsInternal(lhs: unknown, rhs: unknown, seen: Set<unknown>): boolean {
  if (lhs === rhs) {
    return true;
  }
  if (!lhs || !rhs || typeof lhs !== 'object' || typeof rhs !== 'object') {
    return false;
  }
  assert(!seen.has(lhs), 'arguments object has circular.');
  seen.add(lhs);
  const matches = Array.isArray(lhs)
    ? Array.isArray(rhs) && equalArrays(lhs, rhs, seen)
    : !Array.isArray(rhs) &&
      equalRecords(lhs as Record<string, unknown>, rhs as Record<string, unknown>, seen);
  if (!matches) {
    return false;
  }
  seen.delete(lhs);
  return true;
}

function equalArrays(lhs: unknown[], rhs: unknown[], seen: Set<unknown>): boolean {
  if (lhs.length !== rhs.length) {
    return false;
  }
  for (let index = 0; index < lhs.length; index++) {
    if (!equalsInternal(lhs[index], rhs[index], seen)) {
      return false;
    }
  }
  return true;
}

function equalRecords(
  lhs: Record<string, unknown>,
  rhs: Record<string, unknown>,
  seen: Set<unknown>,
): boolean {
  const lhsKeys = Object.keys(lhs).sort();
  const rhsKeys = Object.keys(rhs).sort();
  return (
    equalsInternal(lhsKeys, rhsKeys, seen) &&
    lhsKeys.every((key) => equalsInternal(lhs[key], rhs[key], seen))
  );
}

/**
 * 提供对象的深度对比是否相等
 *
 * 目前支持的是js中的基础类型，如果需要支持一些高级类型，请联系基建侧同学。
 * 注意：对象内部出现循环依赖时，会throw error
 */
export function deepEqual(lhs: unknown, rhs: unknown): boolean {
  return equalsInternal(lhs, rhs, new Set());
}
