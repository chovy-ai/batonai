export function deepClone<T>(obj: T): T {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }
  if (obj instanceof RegExp) {
    return obj;
  }
  const result = (Array.isArray(obj) ? [] : {}) as Record<string, unknown>;
  Object.entries(obj).forEach(([key, value]) => {
    result[key] = value && typeof value === 'object' ? deepClone(value) : value;
  });
  return result as T;
}
