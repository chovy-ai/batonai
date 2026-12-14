// 事件触发器

// 事件监听
export type { Event } from './emitter';
export { Emitter } from './emitter';
// 针对事件抛出过程中，遇到错误，对应的处理方案（构建Emitter对象中参数）
// 异步抛出错误
// 同步抛出错误
// 忽略错误
export { asyncUnexpectedError, ignoreUnexpectedError, syncUnexpectedError } from './error-handler';
// 辅助函数，监听事件一次后解绑
export { listenOnce } from './once';
// 状态扭转事件监听
export type { PhaseEvent, WhenPhaseEvent } from './phase-emitter';
// 状态扭转事件触发器
// 需要绑定生命周期，默认提供事件补发
// 快捷事件类型
export { PhaseEmitter, ShortcutEventMode } from './phase-emitter';
// 辅助函数，生成快捷事件
// 生成一个异步快捷事件
// 生成一个同步快捷事件
export { makeAsyncShortcutEvent, makeSyncShortcutEvent } from './shortcut-event-utils';
// 辅助常量，空事件监听，永不触发
export { NeverEvent } from './utils';
// 辅助函数，监听事件满足回调后解绑
export { listenWhen } from './when';
