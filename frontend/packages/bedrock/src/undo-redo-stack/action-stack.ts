import { Emitter, type Event } from '../event';
import type { IActionStackElement } from './element';

export class BaseActionUndoRedoStack<T extends IActionStackElement> {
  // 当undo结束后触发
  public onDidUndo: Event<[T[]]>;
  // 当redo结束后触发
  public onDidRedo: Event<[T[]]>;
  // 当栈发生变化时触发
  public onStackChange: Event<[]>;

  protected readonly _past: T[] = [];
  protected readonly _future: T[] = [];

  protected _onDidUndo = new Emitter<[T[]]>();
  protected _onDidRedo = new Emitter<[T[]]>();
  protected _onStackChange = new Emitter<[]>();

  constructor(protected readonly _limitSize = Infinity) {
    this.onDidUndo = this._onDidUndo.event;
    this.onDidRedo = this._onDidRedo.event;
    this.onStackChange = this._onStackChange.event;
  }

  /**
   * 进行撤销
   *
   * 注意：该方法不允许被子类重写
   */
  readonly undo = (): void => {
    if (!this.canUndo()) {
      return;
    }
    const elements = this._popPastElements();
    if (elements.length <= 0) {
      return;
    }
    for (const elem of elements) {
      elem.undo();
      this._future.push(elem);
    }
    this._onDidUndo.fire(elements);
    this._onStackChange.fire();
  };

  /**
   * 进行重做
   *
   * 注意：该方法不允许被子类重写
   */
  readonly redo = (): void => {
    if (!this.canRedo()) {
      return;
    }
    const elements = this._popFutureElements();
    if (elements.length <= 0) {
      return;
    }
    for (const elem of elements) {
      elem.redo();
      this._past.push(elem);
    }
    this._onDidRedo.fire(elements);
    this._onStackChange.fire();
  };

  /**
   * 追加操作进入栈中
   *
   * 注意：该方法不允许被子类重写
   */
  readonly pushElement = (element: T): void => {
    this._future.length = 0;
    if (this._isOverflow(element)) {
      this._past.shift();
    }
    this._past.push(element);
    this._onStackChange.fire();
  };

  /**
   * 是否可以撤销。子类可以重写
   */
  public canUndo(): boolean {
    return this._past.length > 0;
  }

  /**
   * 是否可以重做。子类可以重写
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
  public reset(): void {
    if (this._past.length === 0 && this._future.length === 0) {
      return;
    }
    this._past.length = 0;
    this._future.length = 0;
    this._onStackChange.fire();
  }

  /**
   * 在undo时找出Past中的元素。子类可以重写
   */
  protected _popPastElements(): T[] {
    return this._past.length ? this._past.splice(-1) : [];
  }

  /**
   * 在redo时找出Future中的元素。子类可以重写
   */
  protected _popFutureElements(): T[] {
    return this._future.length ? this._future.splice(-1) : [];
  }

  /**
   * 判断新添加元素，是否会超出栈的大小。子类可以重写
   */
  protected _isOverflow(_elem: T) {
    return this._past.length >= this._limitSize;
  }
}
