// Typescript 提供的 Omit 函数会导致联合结构丢失，额外包装实现
// https://stackoverflow.com/questions/57103834/typescript-omit-a-property-from-all-interfaces-in-a-union-but-keep-the-union-s/57103940#57103940

export type DistributiveOmit<T, K extends keyof unknown> = T extends unknown ? Omit<T, K> : never;
