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
    if (event.key === 'Enter' && highlightIndex >= 0) {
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

  return (
    <div
      data-slot="right-panel-empty-state"
      className="flex h-full min-h-0 flex-1 items-center justify-center p-6"
    >
      <div className="flex w-full max-w-64 flex-col gap-2">
        <p className="px-2 text-xs font-medium text-muted-foreground">{title}</p>
        <div
          className="flex flex-col gap-0.5 outline-none"
          role="menu"
          tabIndex={0}
          aria-label={title}
          onKeyDown={handleKeyDown}
        >
          {actions.map((action) => {
            const Icon = ACTION_ICONS[action.kind];
            const availIdx = availableActions.findIndex((item) => item.kind === action.kind);
            const highlighted = action.available && availIdx >= 0 && availIdx === highlightIndex;

            const row = (
              <button
                key={action.kind}
                type="button"
                role="menuitem"
                data-surface-kind={action.kind}
                disabled={!action.available}
                aria-disabled={!action.available || undefined}
                onClick={action.available ? handleButtonClick : undefined}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors outline-none',
                  action.available
                    ? 'cursor-pointer text-foreground hover:bg-accent focus-visible:bg-accent'
                    : 'cursor-not-allowed text-muted-foreground/60 opacity-64',
                  highlighted && 'bg-accent text-accent-foreground',
                )}
              >
                <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{action.label}</span>
                  {action.description ? (
                    <span className="truncate text-2xs text-muted-foreground">
                      {action.description}
                    </span>
                  ) : null}
                </span>
                <Kbd className="shrink-0">{action.shortcut}</Kbd>
              </button>
            );

            if (!action.available && action.disabledReason) {
              return (
                <SharedTooltipTrigger key={action.kind} label={action.disabledReason} side="left">
                  <span className="block">{row}</span>
                </SharedTooltipTrigger>
              );
            }
            return row;
          })}
        </div>
      </div>
    </div>
  );
});
