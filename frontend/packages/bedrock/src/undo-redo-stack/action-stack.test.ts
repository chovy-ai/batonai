import { BaseActionUndoRedoStack } from './action-stack';
import type { IActionStackElement } from './element';

class Data implements IActionStackElement {
  constructor(
    private readonly _undo: () => void,
    private readonly _redo: () => void,
  ) {}

  undo() {
    this._undo();
  }

  redo() {
    this._redo();
  }
}

describe('BaseActionUndoRedoStack', () => {
  // 默认情况不能undo
  it('canUndo1', () => {
    const stack = new BaseActionUndoRedoStack();
    expect(stack.canUndo()).toBeFalsy();
  });

  // 有了数据，可以undo
  it('canUndo2', () => {
    const stack = new BaseActionUndoRedoStack();
    const elem = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem);
    expect(stack.canUndo()).toBeTruthy();
  });

  // 有数据，但是被undo过了
  it('canUndo3', () => {
    const stack = new BaseActionUndoRedoStack();
    const elem = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem);
    stack.undo();
    expect(stack.canUndo()).toBeFalsy();
  });

  // 默认情况不能redo
  it('canRedo1', () => {
    const stack = new BaseActionUndoRedoStack();
    expect(stack.canRedo()).toBeFalsy();
  });

  // 添加了数据，还是不能redo
  it('canRedo2', () => {
    const stack = new BaseActionUndoRedoStack();
    const elem = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem);
    expect(stack.canRedo()).toBeFalsy();
  });

  // undo过了，可以redo
  it('canRedo3', () => {
    const stack = new BaseActionUndoRedoStack();
    const elem = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem);
    stack.undo();
    expect(stack.canRedo()).toBeTruthy();
  });

  // 本来可以redo，但是添加了新数据
  it('canRedo4', () => {
    const stack = new BaseActionUndoRedoStack();
    const elem = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem);
    stack.undo();
    expect(stack.canRedo()).toBeTruthy();
    stack.pushElement(elem);
    expect(stack.canRedo()).toBeFalsy();
  });

  it('pushElements', () => {
    const stack = new BaseActionUndoRedoStack(2);
    const fn = vi.fn();
    stack.onStackChange(fn);
    const elem1 = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem1);
    expect(fn).toBeCalledTimes(1);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_past').length).toBe(1);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_future').length).toBe(0);

    const elem2 = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem2);
    expect(fn).toBeCalledTimes(2);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_past').length).toBe(2);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_future').length).toBe(0);

    stack.undo();
    expect(fn).toBeCalledTimes(3);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_past').length).toBe(1);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_future').length).toBe(1);

    const elem3 = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem3);
    expect(fn).toBeCalledTimes(4);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_past').length).toBe(2);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_future').length).toBe(0);

    const elem4 = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem4);
    expect(fn).toBeCalledTimes(5);
    // 命中了最大限制，长度还是2个
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_past').length).toBe(2);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_past')[1]).toBe(elem4);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_past')[0]).toBe(elem3);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_future').length).toBe(0);
  });

  // 没有数据时候undo
  it('undo1', () => {
    const stack = new BaseActionUndoRedoStack();
    const fn = vi.fn();
    stack.onDidUndo(fn);
    stack.undo();
    expect(fn).toBeCalledTimes(0);
  });

  // 有数据时候undo
  it('undo2', () => {
    const stack = new BaseActionUndoRedoStack();
    const fn = vi.fn();
    stack.onDidUndo(fn);
    const undoFn = vi.fn();
    const redoFn = vi.fn();
    const elem = new Data(undoFn, redoFn);
    stack.pushElement(elem);
    stack.undo();
    expect(fn).toBeCalledTimes(1);
    expect(undoFn).toBeCalledTimes(1);
    expect(redoFn).toBeCalledTimes(0);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_past').length).toBe(0);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_future').length).toBe(1);
  });

  // 没有数据时候redo
  it('redo1', () => {
    const stack = new BaseActionUndoRedoStack();
    const fn = vi.fn();
    stack.onDidUndo(fn);
    stack.redo();
    expect(fn).toBeCalledTimes(0);
  });

  // 有数据时候redo
  it('redo2', () => {
    const stack = new BaseActionUndoRedoStack();
    const fn = vi.fn();
    stack.onDidRedo(fn);
    const undoFn = vi.fn();
    const redoFn = vi.fn();
    const elem = new Data(undoFn, redoFn);
    stack.pushElement(elem);
    stack.undo();
    expect(fn).toBeCalledTimes(0);
    expect(undoFn).toBeCalledTimes(1);
    expect(redoFn).toBeCalledTimes(0);

    stack.redo();
    expect(fn).toBeCalledTimes(1);
    expect(undoFn).toBeCalledTimes(1);
    expect(redoFn).toBeCalledTimes(1);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_past').length).toBe(1);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_future').length).toBe(0);
  });

  it('clear', () => {
    const fn = vi.fn();
    const stack = new BaseActionUndoRedoStack();
    stack.onStackChange(fn);

    const undoFn = vi.fn();
    const redoFn = vi.fn();
    const elem = new Data(undoFn, redoFn);

    // 本身没有元素，所以没有抛出事件
    stack.clearRedo();
    stack.clearUndo();
    stack.reset();
    expect(fn).toBeCalledTimes(0);

    // 有undo元素，但是清除
    stack.pushElement(elem);
    fn.mockReset();
    expect(stack.canUndo()).toBeTruthy();
    stack.clearUndo();
    expect(fn).toBeCalledTimes(1);
    expect(stack.canUndo()).toBeFalsy();

    // 有redo元素，但是清除
    stack.pushElement(elem);
    stack.pushElement(elem);
    stack.pushElement(elem);
    stack.undo();
    fn.mockReset();
    expect(stack.canRedo()).toBeTruthy();
    stack.clearRedo();
    expect(fn).toBeCalledTimes(1);
    expect(stack.canRedo()).toBeFalsy();

    stack.undo();
    expect(stack.canUndo()).toBeTruthy();
    expect(stack.canRedo()).toBeTruthy();
    fn.mockReset();
    stack.reset();
    expect(fn).toBeCalledTimes(1);
    expect(stack.canUndo()).toBeFalsy();
    expect(stack.canRedo()).toBeFalsy();
  });
});

describe('DerivedUndoRedoStack', () => {
  // 整一个奇怪的undoredostack，主要是测试复写基类方法
  class UntrustedUndoRedoStack extends BaseActionUndoRedoStack<IActionStackElement> {
    canUndo() {
      return true;
    }

    canRedo() {
      return true;
    }

    protected _popPastElements(): IActionStackElement[] {
      const elems = [...this._past];
      this._past.length = 0;
      return elems;
    }

    protected _popFutureElements(): IActionStackElement[] {
      const elems = [...this._future];
      this._future.length = 0;
      return elems;
    }

    protected _isOverflow(_elem: IActionStackElement) {
      if (this._future.length > 0) {
        return true;
      }
      return false;
    }
  }

  // 虽然canUndo永远是true，但是undo没有真的触发，所以不会抛出事件
  it('undo1', () => {
    const stack = new UntrustedUndoRedoStack();
    const fn = vi.fn();
    stack.onDidUndo(fn);
    stack.undo();
    expect(fn).toBeCalledTimes(0);
  });

  // 验证_popPastElements重写成功
  it('undo2', () => {
    const stack = new UntrustedUndoRedoStack();
    const fn = vi.fn();
    stack.onDidUndo(fn);
    const undoFn = vi.fn();
    const redoFn = vi.fn();
    const elem = new Data(undoFn, redoFn);
    // 添加了三次
    stack.pushElement(elem);
    stack.pushElement(elem);
    stack.pushElement(elem);
    stack.undo();
    expect(fn).toBeCalledTimes(1);
    expect(undoFn).toBeCalledTimes(3);
    expect(redoFn).toBeCalledTimes(0);
  });

  // 虽然canRedo永远是true，但是redo没有真的触发，所以不会抛出事件
  it('redo1', () => {
    const stack = new UntrustedUndoRedoStack();
    const fn = vi.fn();
    stack.onDidRedo(fn);
    stack.redo();
    expect(fn).toBeCalledTimes(0);
  });

  // 验证_popFutureElements重写成功
  it('redo2', () => {
    const stack = new UntrustedUndoRedoStack();
    const fn = vi.fn();
    stack.onDidRedo(fn);
    const undoFn = vi.fn();
    const redoFn = vi.fn();
    const elem = new Data(undoFn, redoFn);
    // 添加了三次
    stack.pushElement(elem);
    stack.pushElement(elem);
    stack.pushElement(elem);
    stack.undo();
    stack.redo();
    expect(fn).toBeCalledTimes(1);
    expect(undoFn).toBeCalledTimes(3);
    expect(redoFn).toBeCalledTimes(3);
  });

  // 验证_isOverflow重写成功
  it('isOverflow', () => {
    const stack = new UntrustedUndoRedoStack(1);
    const elem = new Data(vi.fn(), vi.fn());
    stack.pushElement(elem);
    stack.pushElement(elem);
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_isOverflow').call(stack, elem)).toBeFalsy();
    stack.undo();
    // eslint-disable-next-line dot-notation, @typescript-eslint/dot-notation
    expect(Reflect.get(stack, '_isOverflow').call(stack, elem)).toBeTruthy();
  });
});
