import {
  type MouseEvent,
  memo,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { FileDiff, Files, Globe2, ListTree, MessagesSquare, TerminalSquare } from '../../icons';
import { cn } from '../../lib/cn';
import { Kbd } from '../kbd/kbd';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import {
  hasBlockingOverlay,
  isTypingContext,
  type RightPanelCreateAction,
  type RightPanelCreateKind,
} from './right-panel-types';

export interface RightPanelEmptyStateProps {
  readonly active?: boolean;
  readonly title: string;
  readonly actions: readonly RightPanelCreateAction[];
  readonly onSelectAction: (kind: RightPanelCreateKind) => void;
}

const ACTION_ICONS: Readonly<Record<RightPanelCreateKind, typeof Files>> = {
  subtasks: ListTree,
  'side-chat': MessagesSquare,
  files: Files,
  diff: FileDiff,
  preview: Globe2,
  terminal: TerminalSquare,
};

export const RightPanelEmptyState = memo(function RightPanelEmptyState({
  active = true,
  title,
  actions,
  onSelectAction,
}: RightPanelEmptyStateProps) {
  const [highlight, setHighlight] = useState(-1);
  const availableActions = actions.filter((action) => action.available);
  const highlightIndex =
    availableActions.length === 0 ? -1 : Math.min(highlight, availableActions.length - 1);

  const handleGlobalShortcut = usePersistCallback((event: KeyboardEvent) => {
    if (
      !active ||
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey ||
      event.isComposing
    ) {
      return;
    }
    if (hasBlockingOverlay()) {
      return;
    }
    const target = event.composedPath()[0] ?? event.target;
    if (isTypingContext(target)) {
      return;
    }
    const pressed = event.key.toUpperCase();
    const matched = availableActions.find((action) => action.shortcut.toUpperCase() === pressed);
    if (!matched) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onSelectAction(matched.kind);
  });

  useEffect(() => {
    if (!active) {
      return;
    }
    const listener = (event: KeyboardEvent) => handleGlobalShortcut(event);
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, [active]);

  const handleKeyDown = usePersistCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (availableActions.length === 0) {
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      event.preventDefault();
      setHighlight((highlightIndex + 1) % availableActions.length);
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      event.preventDefault();
      setHighlight(highlightIndex <= 0 ? availableActions.length - 1 : highlightIndex - 1);
      return;
    }
    if (event.key === 'Enter' && event.target === event.currentTarget && highlightIndex >= 0) {
      const target = availableActions[highlightIndex];
      if (target) {
        event.preventDefault();
        onSelectAction(target.kind);
      }
    }
  });

  const handleButtonClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const kind = event.currentTarget.dataset.surfaceKind as RightPanelCreateKind | undefined;
    if (kind) {
      onSelectAction(kind);
    }
  });

  const handleRowEnter = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const idx = Number(event.currentTarget.dataset.availableIndex);
    if (!Number.isNaN(idx)) {
      setHighlight(idx);
    }
  });

  const handleRowLeave = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const idx = Number(event.currentTarget.dataset.availableIndex);
    setHighlight((current) => (current === idx ? -1 : current));
  });

  return (
    <div
      data-slot="right-panel-empty-state"
      data-workspace-focus-default=""
      className="scrollbar-gutter-both flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-6 pb-(--baton-workspace-topbar-height) outline-none"
    >
      <div className="w-full max-w-xs py-6">
        <h3 className="mb-3 text-center text-sm font-medium text-foreground">{title}</h3>
        <div
          role="toolbar"
          aria-orientation="vertical"
          aria-label={title}
          onKeyDown={handleKeyDown}
          className="flex flex-col gap-0.5 outline-none"
        >
          {actions.map((action) => {
            const Icon = ACTION_ICONS[action.kind];
            if (!action.available) {
              const disabledRow = (
                <button
                  type="button"
                  data-surface-kind={action.kind}
                  disabled
                  aria-disabled="true"
                  className="flex h-8 w-full cursor-default items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-foreground opacity-50"
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{action.label}</span>
                  <Kbd>{action.shortcut}</Kbd>
                </button>
              );
              if (action.disabledReason) {
                return (
                  <SharedTooltipTrigger key={action.kind} label={action.disabledReason} side="top">
                    <span className="block">{disabledRow}</span>
                  </SharedTooltipTrigger>
                );
              }
              return <span key={action.kind}>{disabledRow}</span>;
            }

            const availIdx = availableActions.findIndex((item) => item.kind === action.kind);
            const highlighted = availIdx >= 0 && availIdx === highlightIndex;

            return (
              <button
                key={action.kind}
                type="button"
                data-surface-kind={action.kind}
                data-available-index={availIdx}
                onClick={handleButtonClick}
                onMouseEnter={handleRowEnter}
                onMouseLeave={handleRowLeave}
                className={cn(
                  'flex h-8 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-left text-sm text-foreground transition-colors outline-none hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                  highlighted && 'bg-accent/60',
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1 truncate">{action.label}</span>
                <Kbd>{action.shortcut}</Kbd>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
