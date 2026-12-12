import { memo } from 'react';
import { createStrokeIcon } from './baton-icon';
import type { BatonIconProps } from './baton-icon-context';

const PlaceholderCircle = createStrokeIcon('task-unassigned', [
  ['circle', { cx: '12', cy: '12', r: String(34 / 3) }],
]);

/** An empty 18px assignee avatar: 8.5px radius and 2.5px dashes in task v3. */
export const TaskUnassigned = memo(function TaskUnassigned(props: BatonIconProps) {
  return (
    <PlaceholderCircle
      size={18}
      strokeWidth={4 / 3}
      strokeDasharray={`${10 / 3} ${10 / 3}`}
      strokeLinecap="butt"
      {...props}
    />
  );
});
