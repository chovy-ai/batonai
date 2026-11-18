import { deepClone } from './deep-clone';

describe('deepClone function', () => {
  test('should return null when given null', () => {
    expect(deepClone(null)).toBeNull();
  });

  test('should return undefined when given undefined', () => {
    expect(deepClone(undefined)).toBeUndefined();
  });

  test('should return the same value when given a non-object primitive', () => {
    expect(deepClone(123)).toBe(123);
    expect(deepClone('hello')).toBe('hello');
    expect(deepClone(true)).toBe(true);
  });

  test('should return a deep clone of the object', () => {
    const obj = {
      name: 'John',
      age: 25,
      hobbies: ['reading', 'coding'],
      address: {
        city: 'New York',
        country: 'USA',
      },
    };
    const clonedObj = deepClone(obj);

    expect(clonedObj).toEqual(obj);
    expect(clonedObj === obj).toBe(false); // check if it's a deep clone
    expect(clonedObj.address === obj.address).toBe(false); // check if nested objects are also deeply cloned
    expect(Array.isArray(clonedObj.hobbies)).toBe(true); // check if arrays are cloned
  });

  test('should return the same RegExp object when an instance of a RegExp is passed', () => {
    const regex = /abc/;
    expect(deepClone(regex)).toBe(regex);
  });
});
