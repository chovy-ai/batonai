export interface IActionStackElement {
  undo: () => void;
  redo: () => void;
}
