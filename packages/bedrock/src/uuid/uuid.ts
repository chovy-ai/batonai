declare const crypto:
  | undefined
  | {
      // https://developer.mozilla.org/en-US/docs/Web/API/Crypto/getRandomValues#browser_compatibility
      getRandomValues?: (data: Uint8Array) => Uint8Array;
      // https://developer.mozilla.org/en-US/docs/Web/API/Crypto/randomUUID#browser_compatibility
      randomUUID?: () => UuidString;
    };

const pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type UuidString = `${string}-${string}-${string}-${string}-${string}`;

/**
 * 判断一个字符串，是否是标准的UUID
 */
export function isUuid(value: string): boolean {
  return pattern.test(value);
}

/**
 * 生成一个标准的UUID
 */
export const generateUuid = ((): (() => UuidString) => {
  // 优先使用 randomUUID
  if (typeof crypto === 'object' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID.bind(crypto);
  }

  // 其次尝试使用 randomValues
  let getRandomValues: (bucket: Uint8Array) => Uint8Array;
  if (typeof crypto === 'object' && typeof crypto.getRandomValues === 'function') {
    getRandomValues = crypto.getRandomValues.bind(crypto);
  } else {
    getRandomValues = (bucket: Uint8Array): Uint8Array => {
      for (let i = 0; i < bucket.length; i++) {
        bucket[i] = Math.floor(Math.random() * 256);
      }
      return bucket;
    };
  }

  const data = new Uint8Array(16);
  const hex: string[] = [];
  for (let i = 0; i < 256; i++) {
    hex.push(i.toString(16).padStart(2, '0'));
  }

  return (): UuidString => {
    getRandomValues(data);

    data[6]! = (data[6]! & 0x0f) | 0x40;
    data[8]! = (data[8]! & 0x3f) | 0x80;

    let i = 0;
    let result = '';
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += '-';
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += '-';
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += '-';
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += '-';
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    result += hex[data[i++]!];
    return result as UuidString;
  };
})();

/**
 * 生成一个标准且字母大写的UUID
 */
export const generateUpperCaseUuid = () => generateUuid().toUpperCase();
export const uuid = generateUuid;
export const upperCaseUuid = generateUpperCaseUuid;
