import {
  cloneElement,
  isValidElement,
  memo,
  type ReactElement,
  type ReactNode,
  useContext,
} from 'react';
import type { SafePolygonSide } from '../../lib/safe-polygon';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipPopup, type TooltipVariant } from '../tooltip/tooltip-popup';
import { TooltipTrigger } from '../tooltip/tooltip-trigger';
import { SharedTooltipContext } from './shared-tooltip-context';
import { type SharedTooltipTriggerHandlers, useSharedTooltip } from './use-shared-tooltip';

export interface SharedTooltipTriggerProps {
  readonly content?: ReactNode;
  readonly label?: ReactNode;
  readonly side?: SafePolygonSide;
  readonly align?: 'start' | 'center' | 'end';
  readonly sideOffset?: number;
  readonly variant?: TooltipVariant;
  readonly className?: string;
  readonly delay?: number;
  readonly disabled?: boolean;
  readonly render?: ReactElement<SharedTooltipTriggerHandlers>;
  readonly children?: ReactNode;
}

export const SharedTooltipTrigger = memo(function SharedTooltipTrigger({
  content,
  label,
  side = 'top',
  align,
  sideOffset,
  variant,
  className,
  delay,
  disabled,
  render,
  children,
}: SharedTooltipTriggerProps) {
  const api = useContext(SharedTooltipContext);
  const childElement = isValidElement<SharedTooltipTriggerHandlers>(children)
    ? children
    : undefined;
  const element = render ?? childElement;
  const tooltipContent = content ?? label;
  const inactive = Boolean(disabled || tooltipContent == null);
  const existing = isValidElement(element) ? element.props : undefined;
  const handlers = useSharedTooltip(
    inactive
      ? null
      : { content: tooltipContent, side, align, sideOffset, variant, className, delay },
    existing,
  );

  if (!isValidElement(element)) {
    return children ?? null;
  }

  if (api) {
    return render && children !== undefined
      ? cloneElement(element, handlers, children)
      : cloneElement(element, handlers);
  }

  return (
    <Tooltip disabled={inactive}>
      <TooltipTrigger render={element}>{render ? children : undefined}</TooltipTrigger>
      <TooltipPopup
        side={side}
        align={align}
        sideOffset={sideOffset}
        variant={variant}
        className={className}
      >
        {tooltipContent}
      </TooltipPopup>
    </Tooltip>
  );
});
