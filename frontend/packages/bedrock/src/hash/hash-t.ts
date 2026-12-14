function doHash(obj: unknown, hashVal: number): number {
  switch (typeof obj) {
    case 'object':
      if (obj === null) {
        return numberHash(349, hashVal);
      } else if (Array.isArray(obj)) {
        return arrayHash(obj, hashVal);
      }
      return objectHash(obj, hashVal);
    case 'string':
      return stringHash(obj, hashVal);
    case 'boolean':
      return booleanHash(obj, hashVal);
    case 'number':
      return numberHash(obj, hashVal);
    case 'undefined':
      return numberHash(937, hashVal);
    default:
      return numberHash(617, hashVal);
  }
}

export function numberHash(val: number, initialHashVal = 0): number {
  // 将原始的hash值扩大范围，结果强制为int32整数
  return ((initialHashVal << 5) - initialHashVal + val) | 0;
}

export function arrayHash(arr: unknown[], initialHashVal: number): number {
  return arr.reduce<number>(
    (hashVal, item) => doHash(item, hashVal),
    numberHash(104579, initialHashVal),
  );
}

export function stringHash(s: string, hashVal = 0): number {
  let result = numberHash(149417, hashVal);
  for (let i = 0, { length } = s; i < length; i++) {
    result = numberHash(s.charCodeAt(i), result);
  }
  return result;
}

export function objectHash(obj: object, initialHashVal = 0): number {
  const entries = obj as Record<string, unknown>;
  return Object.keys(obj)
    .sort()
    .reduce(
      (hashVal, key) => doHash(entries[key], stringHash(key, hashVal)),
      numberHash(181387, initialHashVal),
    );
}

export function booleanHash(b: boolean, initialHashVal: number): number {
  return numberHash(b ? 433 : 863, initialHashVal);
}
