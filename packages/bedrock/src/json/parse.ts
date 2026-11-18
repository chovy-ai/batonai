import { assert } from '../assert';

/**
 * 解析 json 字符串，如果解析失败，返回空对象。
 * @param value 序列化后的 json 字符串，注意，一定是json字符串
 * @returns 反序列化的 json 字符串对应的对象，如果解析异常，返回空对象
 */
export function safeJsonParse(
  value: string,
  fallback: Record<string, unknown> = {},
): Record<string, unknown> {
  if (!value) {
    return fallback;
  }

  try {
    assert(typeof value === 'string');
    return JSON.parse(value);
  } catch (_e) {
    return fallback;
  }
}
