import { cloneElement, isValidElement, memo, type ReactElement, type ReactNode } from 'react';
import type { SafePolygonSide } from '../../lib/safe-polygon';
import { type SharedTooltipTriggerHandlers, useSharedTooltip } from './use-shared-tooltip';

export interface SharedTooltipTriggerProps {
  readonly content?: ReactNode;
  readonly label?: ReactNode;
  readonly side?: SafePolygonSide;
  readonly align?: 'start' | 'center' | 'end';
  readonly sideOffset?: number;
  readonly className?: string;
  readonly delay?: number;
  readonly disabled?: boolean;
  readonly render?: ReactElement<SharedTooltipTriggerHandlers>;
  readonly children?: ReactElement<SharedTooltipTriggerHandlers>;
}

export const SharedTooltipTrigger = memo(function SharedTooltipTrigger({
  content,
  label,
  side,
  align,
  sideOffset,
  className,
  delay,
  disabled,
  render,
  children,
}: SharedTooltipTriggerProps) {
  const element = render ?? children;
  const tooltipContent = content ?? label;
  const existing = isValidElement(element) ? element.props : undefined;
  const handlers = useSharedTooltip(
    disabled || tooltipContent == null
      ? null
      : { content: tooltipContent, side, align, sideOffset, className, delay },
    existing,
  );

  if (!isValidElement(element)) {
    return element ?? null;
  }

  return cloneElement(element, handlers);
});
