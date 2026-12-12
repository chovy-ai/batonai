import { type ComponentProps, memo, type ReactNode, useMemo } from 'react';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { projectToneIndex } from '../project-icon/project-icon';
import { taskTextWidth } from './task-text-width';

const tones = [
  'bg-project-badge-0 text-project-badge-0-foreground',
  'bg-project-badge-1 text-project-badge-1-foreground',
  'bg-project-badge-2 text-project-badge-2-foreground',
  'bg-project-badge-3 text-project-badge-3-foreground',
  'bg-project-badge-4 text-project-badge-4-foreground',
  'bg-project-badge-5 text-project-badge-5-foreground',
  'bg-project-badge-6 text-project-badge-6-foreground',
  'bg-project-badge-7 text-project-badge-7-foreground',
];
const presets = {
  directory: {
    font: 11,
    padding: 14,
    icon: 14,
    classes:
      'h-5.25 rounded-(--baton-radius-thumbnail) pl-1.75 pr-1.25 text-micro [&>span]:-translate-y-px',
  },
  notice: {
    font: 11.5,
    padding: 16,
    icon: 14,
    classes:
      'h-5.75 rounded-(--baton-radius-thumbnail) pl-2 pr-1 text-task-chip [&>span]:-translate-y-px',
  },
  check: {
    font: 11,
    padding: 14,
    icon: 14,
    classes: 'h-4.75 rounded-full pl-1.75 pr-1 text-micro [&>span]:-translate-y-px',
  },
  mention: {
    font: 12,
    padding: 14,
    icon: 14,
    classes: 'h-5.25 rounded-(--baton-radius-thumbnail) pl-1.75 pr-1.25 text-caption font-semibold',
  },
  card: {
    font: 11.5,
    padding: 14,
    icon: 14,
    classes: 'h-5.25 rounded-(--baton-radius-thumbnail) px-1.75 text-task-chip',
  },
  property: {
    font: 12,
    padding: 16,
    icon: 14,
    classes: 'h-6 rounded-(--baton-radius-stream-control) pl-2 pr-1 text-caption',
  },
  status: { font: 12, padding: 18, icon: 14, classes: 'h-6 rounded-md px-2.25 text-caption' },
  actor: {
    font: 12,
    padding: 15,
    icon: 14,
    classes: 'h-6 rounded-(--baton-radius-stream-control) pl-1.75 pr-1 text-caption',
  },
  project: {
    font: 12,
    padding: 14,
    icon: 16,
    classes: 'h-6 rounded-(--baton-radius-stream-control) pl-1.5 pr-1 text-caption',
  },
  'project-inspector': {
    font: 12,
    padding: 15,
    icon: 16,
    classes: 'h-6 rounded-md pl-1.25 pr-2.5 text-caption',
  },
} as const;

export interface TaskPillProps {
  readonly label: string;
  readonly size?: keyof typeof presets;
  readonly variant?: ComponentProps<typeof Badge>['variant'];
  readonly icon?: ReactNode;
  readonly dotColor?: string;
  readonly outlined?: boolean;
  readonly projectColorKey?: string;
}

/** Native-size task metadata pill, shared by cards, Peek and the property inspector. */
export const TaskPill = memo(function TaskPill({
  label,
  size = 'property',
  variant = 'secondary',
  icon,
  dotColor,
  outlined = false,
  projectColorKey,
}: TaskPillProps) {
  const preset = presets[size];
  const iconGap = size === 'project-inspector' ? 6 : 5;
  const leading = icon ? preset.icon + iconGap : dotColor ? 11 : 0;
  const dimensions = useMemo(
    () =>
      size !== 'status' && size !== 'card' && size !== 'project-inspector'
        ? {
            width:
              taskTextWidth(label, preset.font, size === 'mention' ? 600 : 500) +
              preset.padding +
              leading,
            minWidth: 'max-content',
          }
        : { minWidth: taskTextWidth(label, preset.font) + preset.padding + leading },
    [label, preset.font, preset.padding, leading, size],
  );
  return (
    <Badge
      size="xs"
      variant={variant}
      className={cn(
        'gap-0 py-0 font-medium',
        preset.classes,
        'leading-4',
        outlined && 'ring-shadow-task-pill',
        variant === 'secondary' && size !== 'directory' && 'text-subtle-foreground',
        icon && variant === 'secondary' && 'text-foreground',
        projectColorKey !== undefined && tones[projectToneIndex(projectColorKey)],
      )}
      style={dimensions}
    >
      {icon && (
        <span
          aria-hidden="true"
          className={cn(
            'flex shrink-0 items-center [&_svg]:size-full',
            preset.icon === 16 ? 'size-4' : 'size-3.5',
            iconGap === 6 ? 'mr-1.5' : 'mr-1.25',
          )}
        >
          {icon}
        </span>
      )}
      {dotColor && !icon && (
        <span aria-hidden="true" className="flex w-2.75 shrink-0 items-center">
          <span className="size-[6.4px] rounded-full" style={{ backgroundColor: dotColor }} />
        </span>
      )}
      <span>{label}</span>
    </Badge>
  );
});
