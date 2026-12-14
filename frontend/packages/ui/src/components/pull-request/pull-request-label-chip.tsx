import { type CSSProperties, memo, type ReactNode, useMemo } from 'react';
import { cn } from '../../lib/cn';
import { Badge } from '../badge/badge';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { normalizeLabelHexColor, type PullRequestLabelView } from './pull-request-presentation';

export interface PullRequestLabelChipProps {
  readonly label: PullRequestLabelView;
  readonly size?: 'sm' | 'default';
  readonly focusable?: boolean;
  readonly className?: string;
  readonly children?: ReactNode;
}

export const PullRequestLabelChip = memo(function PullRequestLabelChip({
  label,
  size = 'sm',
  focusable = false,
  className,
  children,
}: PullRequestLabelChipProps) {
  const color = normalizeLabelHexColor(label.color);
  const style = useMemo<CSSProperties | undefined>(
    () => (color ? ({ '--label': color } as CSSProperties) : undefined),
    [color],
  );

  const badge = (
    <Badge
      size={size}
      variant={color ? 'label' : 'secondary'}
      tabIndex={focusable && label.description ? 0 : undefined}
      className={cn(
        'min-w-0 max-w-40 shrink justify-start',
        focusable &&
          label.description &&
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
      style={style}
    >
      <span className="truncate">{label.name}</span>
      {children}
    </Badge>
  );

  if (!label.description) {
    return badge;
  }

  return <SharedTooltipTrigger label={label.description}>{badge}</SharedTooltipTrigger>;
});
