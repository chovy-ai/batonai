import { createFillIcon, createStrokeIcon } from '../baton-icon';

export const SquareKanban = createStrokeIcon('square-kanban', [
  ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '3' }],
  ['path', { d: 'M8 7v10M12 7v6M16 7v8' }],
]);
export const ListTodo = createStrokeIcon('list-todo', [
  ['rect', { x: '3', y: '5', width: '6', height: '6', rx: '1' }],
  ['path', { d: 'm3 17 2 2 4-4M13 6h8M13 12h8M13 18h8' }],
]);
export const CircleUser = createStrokeIcon('circle-user', [
  ['circle', { cx: '12', cy: '12', r: '9' }],
  ['circle', { cx: '12', cy: '10', r: '3' }],
  ['path', { d: 'M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662' }],
]);
export const BellDot = createStrokeIcon('bell-dot', [
  [
    'path',
    {
      d: 'M10.268 21a2 2 0 0 0 3.464 0M13.916 2.314A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.74 7.327A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673 9 9 0 0 1-.585-.665',
    },
  ],
  ['circle', { cx: '18', cy: '8', r: '3' }],
]);

/** Compact task glyphs keep a 9-unit circle to match the task density. */
export const TaskCircle = createStrokeIcon('task-circle', [
  ['circle', { cx: '12', cy: '12', r: '9' }],
]);
export const TaskCircleCheck = createStrokeIcon('task-circle-check', [
  ['circle', { cx: '12', cy: '12', r: '9' }],
  ['path', { d: 'm9 12 2 2 4-4' }],
]);
export const TaskEye = createStrokeIcon('task-eye', [
  ['path', { d: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z' }],
  ['circle', { cx: '12', cy: '12', r: '3' }],
]);
export const TaskPin = createStrokeIcon('task-pin', [
  ['line', { x1: '12', y1: '17', x2: '12', y2: '22' }],
  [
    'path',
    {
      d: 'M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z',
    },
  ],
]);
export const CaretDown = createFillIcon(
  'caret-down',
  { regular: 'M3 6h18L12 18Z' },
  { viewBox: '0 0 24 24' },
);
