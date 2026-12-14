# UndoRedo栈

提供了基础的undoredo栈规范，具体业务方可以直接使用或者继承使用。

## StateUndoRedoStack

state形式undoredo栈的实现，类似Redux这种形式，使用方只需要消费当前的state。

```
// 用法举例
const stack = new StateUndoRedoStack<T>(initialState);

stack.onDidRedo((state) => {
  UI.reset(state);
});
stack.onDidUndo((state) => {
  UI.reset(state);
});

```

特点：

- 每次只会有一个state变更，不会undo的时候，连续触发两个state行为。
- 不建议继承并重写方法，因为这种模式的undoRedoStack，本身就是简单场景使用。

## ActionUndoRedoStack

action形式undoredo栈的实现，相比较state形式会复杂一些，业务方需要明确action存在undo和redo两种行为。

### ActionStackElement

action形式栈中的元素，需要使用方满足接口。  
需要提供`undo`方法和`redo`方法即可。  
下面是一个简单的`IActionStackElement`实现举例：

```
class CommandElement<T> implement IUndoRedoElement {
  private _currentCommand: T;
  private _invertCommand: T;

  undo() {
    this._invertCommand.execute();
    this._reverse();
  }

  redo() {
    this._invertCommand.execute();
    this._reverse();
  }

  private _reverse() {
    swap(this._currentCommand, this._invertCommand);
  }
}
```

特点：

- 禁止继承时重写`undo`，`redo`，`pushElement`这三个方法，因为重写的话会影响生命周期行为。
- 提供默认的容量能力控制，可以重写`isOverflow`方法来业务精细化判断容量大小。
- **可以复写`popPastElements`和`popFutureElements`来实现定制化的出栈逻辑。**

## 其他

- 如果需要其他生命周期，请联系基建侧同学。
- ActionUndoRedoStack中每一次undo、redo执行的粒度是数组，是因为业务场景中可能有联动出栈的情况。
- **如果本身是state场景，但是有一些复杂的逻辑，可以使用Action形式栈模拟。**
- Past、Future命名参考于vscode和redux。
