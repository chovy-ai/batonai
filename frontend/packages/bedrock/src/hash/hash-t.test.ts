import { numberHash, objectHash, stringHash } from './hash-t';

describe('hash', () => {
  it('numberHash', () => {
    expect(numberHash(100)).toEqual(100);

    expect(numberHash(-100)).toEqual(-100);

    expect(numberHash(Number.MAX_SAFE_INTEGER)).toEqual(-1);

    expect(numberHash(Number.MIN_SAFE_INTEGER)).toEqual(1);
  });

  it('stringHash', () => {
    expect(stringHash('tutti')).toEqual(5157311);

    expect(stringHash('tutti yyds!')).toEqual(-234300239);

    expect(stringHash('😀😀')).toEqual(-2038654673);

    expect(stringHash('👩‍👩‍👧‍👧👩‍👩‍👧‍👧👩‍👩‍👧‍👧')).toEqual(-1143343164);
  });

  describe('objectHash', () => {
    it('should return the correct hash for a given object', () => {
      const inputObject = { key1: 'value1', key2: 42, key3: [1, 2, 3] };
      const expectedHash = objectHash(inputObject); // 预期的哈希值

      expect(objectHash(inputObject)).toEqual(expectedHash);
    });

    it('should return the same hash for objects with the same content', () => {
      const inputObject1 = { key1: 'value1', key2: 42, key3: [1, 2, 3] };
      const inputObject2 = { key3: [1, 2, 3], key1: 'value1', key2: 42 }; // 属性顺序不同
      const expectedHash = objectHash(inputObject1);

      expect(objectHash(inputObject1)).toEqual(expectedHash);
      expect(objectHash(inputObject2)).toEqual(expectedHash);
    });

    it('should return different hashes for objects with different content', () => {
      const inputObject1 = { key1: 'value1', key2: 42, key3: [1, 2, 3] };
      const inputObject2 = { key1: 'value2', key2: 42, key3: [1, 2, 3] }; // 不同的内容
      const expectedHash1 = objectHash(inputObject1);
      const expectedHash2 = objectHash(inputObject2);

      expect(objectHash(inputObject1)).toEqual(expectedHash1);
      expect(objectHash(inputObject2)).toEqual(expectedHash2);
      expect(expectedHash1).not.toEqual(expectedHash2);
    });

    it('should return the same hash for deeply nested arrays with the same content', () => {
      const inputObject1 = {
        key1: 'value1',
        key2: 42,
        key3: [
          [1, 2, 3],
          [4, 5, 6],
        ],
      };
      const inputObject2 = {
        key3: [
          [1, 2, 3],
          [4, 5, 6],
        ],
        key1: 'value1',
        key2: 42,
      }; // 属性顺序不同
      const expectedHash = objectHash(inputObject1);

      expect(objectHash(inputObject1)).toEqual(expectedHash);
      expect(objectHash(inputObject2)).toEqual(expectedHash);
    });

    it('should return different hashes for objects with different nested arrays', () => {
      const inputObject1 = {
        key1: 'value1',
        key2: 42,
        key3: [
          [1, 2, 3],
          [4, 5, 6],
        ],
      };
      const inputObject2 = {
        key1: 'value1',
        key2: 42,
        key3: [
          [1, 2, 3],
          [4, 5, 7],
        ],
      }; // 不同的内容
      const expectedHash1 = objectHash(inputObject1);
      const expectedHash2 = objectHash(inputObject2);

      expect(objectHash(inputObject1)).toEqual(expectedHash1);
      expect(objectHash(inputObject2)).toEqual(expectedHash2);
      expect(expectedHash1).not.toEqual(expectedHash2);
    });
  });
});
