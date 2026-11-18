// 任务调度优先级

export type { ICallbackToken } from './scheduler-callback';
// 执行一个调度任务
export { schedulerCallback } from './scheduler-callback';
// 设置调度器配置
// 重置调度器配置
export { schedulerConfig, schedulerResetConfig } from './scheduler-config';
// 分片调度器
export type { IChunkScheduler, IOptions as ISchedulerCallbackOptions } from './type';
export { PriorityLevel } from './type';
