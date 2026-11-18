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
  T extends Record<string, unknown>, // 泛型类型参数 T 表示对象类型
  P extends ObjectKeyPaths<T>, // 泛型类型参数 P 表示路径字符串，必须是 T 可能存在的所有路径之一
> = P extends `${infer K}.${infer R}` // 如果 P 包含 "." 分隔符，则将其拆分成两部分 K 和 R
  ? K extends keyof T // 如果 K 是 T 的属性之一
    ? T[K] extends Record<string, unknown>
      ? // @ts-ignore
        ValueAtPath<T[K], R> // 递归地获取 T[K] 对应的子对象中的 R 路径属性的值
      : never // 否则返回 never 类型（表示不存在）
    : never
  : P extends keyof T // 如果 P 不包含 "." 分隔符，并且是 T 的属性之一
    ? T[P] // 直接返回 T 中对应属性的值
    : never; // 否则返回 never 类型（表示不存在）
