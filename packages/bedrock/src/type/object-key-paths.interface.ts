/**
 * 提取对象的 key 用 . 拼接成 path 形式
 * type T1 = ObjectKeyPaths<{ name: string; age: number }>; // expected to be 'name' | 'age'
 * type T2 = ObjectKeyPaths<{
 *    refCount: number;
 *    person: { name: string; age: number };
 *  }>; // expected to be 'refCount' | 'person' | 'person.name' | 'person.age'
 */

type GenNode<K extends string | number, IsRoot extends boolean> = IsRoot extends true
  ? `${K}`
  : `.${K}` | (K extends number ? `[${K}]` : never);

export type ObjectKeyPaths<
  T extends Record<string, unknown>,
  IsRoot extends boolean = true,
  K extends keyof T = keyof T,
> = K extends string | number
  ?
      | GenNode<K, IsRoot>
      | (T[K] extends Record<string, unknown>
          ? `${GenNode<K, IsRoot>}${ObjectKeyPaths<T[K], false>}`
          : never)
  : never;

/**
 * 获取对象 path 对应的类型
 * type T = ValueAtPath<{ a: { b: number } }, 'a.b'>; // expected to be number
 */
export type ValueAtPath<
  T extends Record<string, unknown>,
  P extends ObjectKeyPaths<T>,
> = ResolveValueAtPath<T, P>;

type ResolveValueAtPath<T, P> = P extends `${infer Key}.${infer Rest}`
  ? Key extends keyof T
    ? T[Key] extends Record<string, unknown>
      ? ResolveValueAtPath<T[Key], Rest>
      : never
    : never
  : P extends keyof T
    ? T[P]
    : never;
