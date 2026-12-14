import { memo, type ReactNode } from 'react';
import { X } from '../../icons';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';

interface PanelTabCloseButtonProps {
  children: ReactNode;
  label: string;
  onClick: () => void;
  tooltip?: string;
}

export const PanelTabCloseButton = memo(function PanelTabCloseButton({
  children,
  label,
  onClick,
  tooltip,
}: PanelTabCloseButtonProps) {
  const button = (
    <button
      type="button"
      className="cursor-pointer group/close relative flex size-4 shrink-0 items-center justify-center rounded-sm hover:bg-muted"
      aria-label={label}
      onClick={onClick}
    >
      <span className="relative flex size-3 items-center justify-center group-hover/tab:hidden group-focus-visible/close:hidden">
        {children}
      </span>
      <X
        className="hidden size-3 group-hover/tab:block group-focus-visible/close:block"
        aria-hidden
      />
    </button>
  );

  if (!tooltip) {
    return button;
  }

  return <SharedTooltipTrigger render={button} label={tooltip} />;
});
