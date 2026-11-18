import type { IDisposable } from '../dispose';
import { makeSafeDisposable } from '../dispose';
import { DisposableLinkedList } from './disposable-linked-list';
import { asyncUnexpectedError } from './error-handler';

export interface EmitterOptions {
  onAddListener?: (
    emitter: object,
    callback: (...args: never[]) => unknown,
    thisArgs: unknown,
  ) => unknown;
  onRemoveListener?: (
    emitter: object,
    callback: (...args: never[]) => unknown,
    thisArgs: unknown,
  ) => unknown;
  onListenerError?: (e: unknown) => void;
}

//
// 事件监听中的回调实体
//
class Listener<TArgs extends unknown[]> {
  private readonly _callback: (...args: TArgs) => void;
  private readonly _callbackThis: unknown | undefined;

  constructor(callback: (...args: TArgs) => void, callbackThis: unknown | undefined) {
    this._callback = callback;
    this._callbackThis = callbackThis;
  }

  invoke(...args: TArgs): void {
    this._callback.call(this._callbackThis, ...args);
  }
}

//
// 存放在EventDeliveryQueue中的元素
//
interface EventDeliveryQueueElement {
  readonly emitter: object;
  readonly deliver: () => void;
}

export class EventDeliveryQueue {
  protected _queue = new DisposableLinkedList<EventDeliveryQueueElement>();

  constructor(private readonly _onListenerError: (e: unknown) => void = asyncUnexpectedError) {}

  get size(): number {
    return this._queue.size;
  }

  push<TArgs extends unknown[]>(
    emitter: Emitter<TArgs>,
    listener: Listener<TArgs>,
    event: TArgs,
  ): void {
    this._queue.push({ emitter, deliver: () => listener.invoke(...event) });
  }

  clear<TArgs extends unknown[]>(emitter: Emitter<TArgs>): void {
    const newQueue = new DisposableLinkedList<EventDeliveryQueueElement>();
    for (const element of this._queue) {
      if (element.emitter !== emitter) {
        newQueue.push(element);
      }
    }
    this._queue = newQueue;
  }

  deliver(): void {
    for (let element = this._queue.shift(); element; element = this._queue.shift()) {
      try {
        element.deliver();
      } catch (e) {
        this._onListenerError(e);
      }
    }
  }
}

export type Event<T extends unknown[]> = (
  listener: (...args: T) => unknown,
  thisArgs?: unknown,
) => IDisposable;

export class Emitter<TArgs extends unknown[]> {
  protected _listeners?: DisposableLinkedList<Listener<TArgs>>;
  private readonly _options?: EmitterOptions;
  private _disposed = false;
  private _event?: Event<TArgs>;
  private _deliveryQueue?: EventDeliveryQueue;

  constructor(options?: EmitterOptions) {
    this._options = options;
  }

  get event(): Event<TArgs> {
    if (this._event) {
      return this._event;
    }

    this._event = (callback: (...args: TArgs) => unknown, thisArgs?: unknown): IDisposable => {
      const listener = new Listener(callback, thisArgs);

      if (!this._listeners) {
        this._listeners = new DisposableLinkedList();
      }

      const removeListener = this._listeners.pushAndGetDisposableNode(listener);

      if (this._options?.onAddListener) {
        this._options.onAddListener(this, callback, thisArgs);
      }

      // 生成可销毁函数返回
      const result = () => {
        if (!this._disposed) {
          removeListener();
          if (this._options?.onRemoveListener) {
            this._options.onRemoveListener(this, callback, thisArgs);
          }
        }
      };

      return makeSafeDisposable(result);
    };

    return this._event;
  }

  dispose(): void {
    if (this._disposed) {
      return;
    }
    this._disposed = true;
    this._listeners?.clear();
    this._deliveryQueue?.clear(this);
  }

  fire(...event: TArgs): void {
    if (!this._listeners || this._listeners.size === 0) {
      return;
    }
    // 绝大部分场景事件只会有一个监听器，针对性进行性能优化，没必要构造DeliveryQueue结构
    const listener = this._listeners.firstNode;
    if (this._listeners.size === 1 && listener) {
      try {
        listener.value.invoke(...event);
      } catch (e) {
        if (this._options?.onListenerError) {
          this._options.onListenerError(e);
        } else {
          asyncUnexpectedError(e);
        }
      }
      return;
    }

    this._deliveryQueue ??= new EventDeliveryQueue(this._options?.onListenerError);

    for (const listener of this._listeners) {
      this._deliveryQueue.push(this, listener, event);
    }
    this._deliveryQueue.deliver();
  }
}
