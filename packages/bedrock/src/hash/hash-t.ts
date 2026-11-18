function doHash(obj: any, hashVal: number): number {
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

export function arrayHash(arr: any[], initialHashVal: number): number {
  initialHashVal = numberHash(104579, initialHashVal);
  return arr.reduce((hashVal, item) => doHash(item, hashVal), initialHashVal);
}

export function stringHash(s: string, hashVal = 0): number {
  hashVal = numberHash(149417, hashVal);
  for (let i = 0, { length } = s; i < length; i++) {
    hashVal = numberHash(s.charCodeAt(i), hashVal);
  }
  return hashVal;
}

export function objectHash(obj: any, initialHashVal = 0): number {
  initialHashVal = numberHash(181387, initialHashVal);
  return Object.keys(obj)
    .sort()
    .reduce((hashVal, key) => {
      hashVal = stringHash(key, hashVal);
      return doHash(obj[key], hashVal);
    }, initialHashVal);
}

export function booleanHash(b: boolean, initialHashVal: number): number {
  return numberHash(b ? 433 : 863, initialHashVal);
}
