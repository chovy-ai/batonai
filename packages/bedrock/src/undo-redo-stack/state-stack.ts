import type { Event } from '../event';
import { Emitter } from '../event';

export class StateUndoRedoStack<T> {
  // 当undo结束后触发
  public onDidUndo: Event<[T]>;
  // 当redo结束后触发
  public onDidRedo: Event<[T]>;
  // 当栈发生变化时触发
  public onStackChange: Event<[]>;

  protected readonly _past: T[] = [];
  protected readonly _future: T[] = [];

  protected _onDidUndo = new Emitter<[T]>();
  protected _onDidRedo = new Emitter<[T]>();
  protected _onStackChange = new Emitter<[]>();

  constructor(
    protected _currentState: T,
    protected readonly _limitSize = Infinity,
  ) {
    this.onDidUndo = this._onDidUndo.event;
    this.onDidRedo = this._onDidRedo.event;
    this.onStackChange = this._onStackChange.event;
  }

  get currentState() {
    return this._currentState;
  }

  /**
   * 进行撤销
   */
  public undo() {
    if (!this.canUndo()) {
      return;
    }
    this._future.push(this._currentState);
    this._currentState = this._past.pop() as T;
    this._onDidUndo.fire(this._currentState);
    this._onStackChange.fire();
  }

  /**
   * 进行重做
   *
   * 注意：该方法不允许被子类重写
   */
  public redo() {
    if (!this.canRedo()) {
      return;
    }
    this._past.push(this._currentState);
    this._currentState = this._future.pop() as T;
    this._onDidRedo.fire(this._currentState);
    this._onStackChange.fire();
  }

  /**
   * 追加操作进入栈中
   *
   * 注意：该方法不允许被子类重写
   */
  public pushElement(element: T) {
    this._future.length = 0;
    if (this._isOverflow(element)) {
      this._past.shift();
    }
    if (this._currentState) {
      this._past.push(this._currentState);
    }
    this._currentState = element;
    this._onStackChange.fire();
  }

  /**
   * 是否可以撤销
   */
  public canUndo(): boolean {
    return this._past.length > 0;
  }

  /**
   * 是否可以重做
   */
  public canRedo(): boolean {
    return this._future.length > 0;
  }

  /**
   * 清除undo
   */
  public clearUndo(): void {
    if (this._past.length === 0) {
      return;
    }
    this._past.length = 0;
    this._onStackChange.fire();
  }

  /**
   * 清除redo
   */
  public clearRedo(): void {
    if (this._future.length === 0) {
      return;
    }
    this._future.length = 0;
    this._onStackChange.fire();
  }

  /**
   * 重置栈
   * 清空undo和redo
   */
  public reset(state: T): void {
    if (this._past.length === 0 && this._future.length === 0 && this._currentState === state) {
      return;
    }
    this._past.length = 0;
    this._future.length = 0;
    this._currentState = state;
    this._onStackChange.fire();
  }

  /**
   * 判断新添加元素，是否会超出栈的大小
   */
  protected _isOverflow(_elem: T) {
    return this._past.length >= this._limitSize;
  }
}
