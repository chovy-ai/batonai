import { StateUndoRedoStack } from './state-stack';

describe('StateUndoRedoStack', () => {
  it('undo', () => {
    const fn = vi.fn();
    const stack = new StateUndoRedoStack<string>('initial');
    stack.onDidRedo(fn);
    stack.onDidUndo(fn);
    expect(stack.currentState).toBe('initial');
    expect(stack.canUndo()).toBeFalsy();
    expect(stack.canUndo()).toBeFalsy();

    stack.pushElement('1');
    stack.pushElement('2');
    stack.pushElement('3');
    expect(stack.currentState).toBe('3');

    stack.undo();
    expect(stack.currentState).toBe('2');
    expect(fn).toBeCalledWith('2');

    stack.undo();
    expect(stack.currentState).toBe('1');
    expect(fn).toBeCalledWith('1');

    stack.undo();
    expect(stack.currentState).toBe('initial');
    expect(fn).toBeCalledWith('initial');
    expect(stack.canUndo()).toBeFalsy();
  });

  it('redo', () => {
    const fn = vi.fn();
    const stack = new StateUndoRedoStack<string>('initial');
    stack.onDidRedo(fn);
    stack.onDidUndo(fn);
    expect(stack.currentState).toBe('initial');
    expect(stack.canUndo()).toBeFalsy();
    expect(stack.canUndo()).toBeFalsy();

    stack.pushElement('1');
    stack.pushElement('2');
    stack.pushElement('3');

    stack.undo();
    expect(stack.currentState).toBe('2');
    expect(fn).toBeCalledWith('2');
    expect(stack.canRedo()).toBeTruthy();

    stack.redo();
    expect(stack.canRedo()).toBeFalsy();
    expect(stack.currentState).toBe('3');
    expect(fn).toBeCalledWith('3');

    stack.undo();
    stack.undo();
    expect(stack.currentState).toBe('1');
    expect(fn).toBeCalledWith('1');
    expect(stack.canRedo()).toBeTruthy();

    stack.pushElement('4');
    expect(stack.canRedo()).toBeFalsy();

    stack.undo();
    expect(stack.currentState).toBe('1');
    expect(fn).toBeCalledWith('1');
    expect(stack.canRedo()).toBeTruthy();

    stack.redo();
    expect(stack.canRedo()).toBeFalsy();
    expect(stack.currentState).toBe('4');
    expect(fn).toBeCalledWith('4');
  });

  it('clear', () => {
    const fn = vi.fn();
    const stack = new StateUndoRedoStack<string>('initial');
    stack.onStackChange(fn);

    // 本身没有元素，所以没有抛出事件
    stack.clearRedo();
    stack.clearUndo();
    stack.reset('initial');
    expect(fn).toBeCalledTimes(0);

    // reset后的state不一样，所以会触发回调
    stack.reset('initial2');
    expect(fn).toBeCalledTimes(1);

    // 有undo元素，但是清除
    stack.pushElement('1');
    fn.mockReset();
    expect(stack.canUndo()).toBeTruthy();
    stack.clearUndo();
    expect(fn).toBeCalledTimes(1);
    expect(stack.canUndo()).toBeFalsy();

    // 有redo元素，但是清除
    stack.pushElement('1');
    stack.pushElement('2');
    stack.pushElement('3');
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
    stack.reset('initial');
    expect(fn).toBeCalledTimes(1);
    expect(stack.canUndo()).toBeFalsy();
    expect(stack.canRedo()).toBeFalsy();
  });
});
