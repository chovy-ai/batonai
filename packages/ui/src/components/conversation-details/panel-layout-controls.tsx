import { memo, useRef } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Maximize2, Minimize2, PanelRight, SquareMenu } from '../../icons';
import { cn } from '../../lib/cn';
import { formatShortcut } from '../../lib/shortcut';
import type { PopoverCreateHandle } from '../popover/popover-create-handle';
import { PopoverTrigger } from '../popover/popover-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { Toggle } from '../toggle/toggle';

export type DetailsPanelPresentation = 'inline' | 'popover';

export interface PanelLayoutControlsLabels {
  readonly toggleDetails: string;
  readonly toggleRightPanel: string;
  readonly rightPanelUnavailable?: string;
  readonly maximizeRightPanel?: string;
  readonly restoreRightPanel?: string;
}

export interface PanelLayoutControlsProps {
  readonly detailsOpen: boolean;
  readonly detailsPresentation?: DetailsPanelPresentation;
  readonly detailsPopoverHandle?: ReturnType<typeof PopoverCreateHandle>;
  readonly detailsShortcut?: string;
  readonly showDetailsControl?: boolean;
  readonly showRightPanelControl?: boolean;
  readonly rightPanelOpen: boolean;
  readonly rightPanelMaximized?: boolean;
  readonly rightPanelAvailable?: boolean;
  readonly rightPanelShortcut?: string;
  readonly maximizeShortcut?: string;
  readonly labels: PanelLayoutControlsLabels;
  readonly onToggleDetails: () => void;
  readonly onToggleRightPanel: () => void;
  readonly onToggleRightPanelMaximized?: () => void;
}

function formatTooltip(label: string, shortcut: string | undefined): string {
  return shortcut ? `${label} (${shortcut})` : label;
}

function isPointerTriggered(event: Event): boolean {
  return 'detail' in event && typeof event.detail === 'number' && event.detail > 0;
}

function focusChatContent(): void {
  if (typeof document === 'undefined') {
    return;
  }
  const target =
    document.querySelector<HTMLElement>('[data-workspace-area="chat"] textarea') ??
    document.querySelector<HTMLElement>('[data-workspace-area="chat"] [contenteditable="true"]') ??
    document.querySelector<HTMLElement>('[data-workspace-area="chat"]');
  target?.focus({ preventScroll: true });
}

export const PanelLayoutControls = memo(function PanelLayoutControls({
  detailsOpen,
  detailsPresentation = 'inline',
  detailsPopoverHandle,
  detailsShortcut,
  showDetailsControl = true,
  showRightPanelControl = true,
  rightPanelOpen,
  rightPanelMaximized = false,
  rightPanelAvailable = true,
  rightPanelShortcut,
  maximizeShortcut,
  labels,
  onToggleDetails,
  onToggleRightPanel,
  onToggleRightPanelMaximized,
}: PanelLayoutControlsProps) {
  const closeFromPanelByPointerRef = useRef(false);

  const resolvedDetailsShortcut = detailsShortcut ?? formatShortcut(['Mod', 'i']);
  const resolvedRightPanelShortcut = rightPanelShortcut ?? formatShortcut(['Mod', 'Alt', 'b']);
  const resolvedMaximizeShortcut = maximizeShortcut ?? formatShortcut(['Mod', 'Alt', 'e']);

  const handleRightPanelPointerDown = usePersistCallback(() => {
    closeFromPanelByPointerRef.current =
      rightPanelOpen &&
      typeof document !== 'undefined' &&
      document.activeElement?.closest('[data-workspace-area="panel"]') != null;
  });

  const handleRightPanelPressedChange = usePersistCallback(
    (_pressed: boolean, details: { event: Event }) => {
      const shouldFocusChat =
        isPointerTriggered(details.event) && closeFromPanelByPointerRef.current;
      closeFromPanelByPointerRef.current = false;
      onToggleRightPanel();
      if (shouldFocusChat) {
        queueMicrotask(focusChatContent);
      }
    },
  );

  const detailsTooltip = formatTooltip(labels.toggleDetails, resolvedDetailsShortcut);
  const rightPanelTooltip = rightPanelAvailable
    ? formatTooltip(labels.toggleRightPanel, resolvedRightPanelShortcut)
    : (labels.rightPanelUnavailable ?? 'Right panel is unavailable');
  const maximizeLabel = rightPanelMaximized
    ? (labels.restoreRightPanel ?? 'Restore panel size')
    : (labels.maximizeRightPanel ?? 'Maximize panel');
  const maximizeTooltip = formatTooltip(maximizeLabel, resolvedMaximizeShortcut);

  const detailsToggle = (
    <Toggle
      variant="ghost"
      size="sm"
      pressed={detailsOpen}
      aria-label={labels.toggleDetails}
      onPressedChange={detailsPresentation === 'popover' ? undefined : onToggleDetails}
      className="relative shrink-0 [-webkit-app-region:no-drag]"
    >
      <SquareMenu className="size-4" />
    </Toggle>
  );

  return (
    <div
      data-slot="panel-layout-controls"
      className="flex h-full shrink-0 items-center gap-1 [-webkit-app-region:no-drag]"
    >
      {onToggleRightPanelMaximized ? (
        <span
          aria-hidden={!rightPanelOpen}
          className={cn(
            'flex shrink-0 transition-opacity duration-150 ease-out motion-reduce:transition-none',
            rightPanelOpen
              ? 'pointer-events-auto opacity-100'
              : 'pointer-events-none hidden opacity-0',
          )}
        >
          <SharedTooltipTrigger label={maximizeTooltip} side="bottom">
            <Toggle
              variant="ghost"
              size="sm"
              pressed={rightPanelMaximized}
              aria-label={maximizeLabel}
              onPressedChange={onToggleRightPanelMaximized}
              className="shrink-0 [-webkit-app-region:no-drag]"
            >
              {rightPanelMaximized ? (
                <Minimize2 className="size-4" />
              ) : (
                <Maximize2 className="size-4" />
              )}
            </Toggle>
          </SharedTooltipTrigger>
        </span>
      ) : null}

      {showDetailsControl ? (
        <SharedTooltipTrigger label={detailsTooltip} side="bottom">
          <span className="flex shrink-0" data-details-panel-toggle="">
            {detailsPresentation === 'popover' && detailsPopoverHandle ? (
              <PopoverTrigger handle={detailsPopoverHandle} render={detailsToggle} />
            ) : (
              detailsToggle
            )}
          </span>
        </SharedTooltipTrigger>
      ) : null}

      {showRightPanelControl ? (
        <SharedTooltipTrigger label={rightPanelTooltip} side="bottom">
          <span className="flex shrink-0">
            <Toggle
              variant="ghost"
              size="sm"
              pressed={rightPanelOpen}
              disabled={!rightPanelAvailable}
              aria-label={labels.toggleRightPanel}
              data-right-panel-toggle=""
              onPointerDown={handleRightPanelPointerDown}
              onPressedChange={handleRightPanelPressedChange}
              className="shrink-0 [-webkit-app-region:no-drag]"
            >
              <PanelRight className="size-4" />
            </Toggle>
          </span>
        </SharedTooltipTrigger>
      ) : null}
    </div>
  );
});
