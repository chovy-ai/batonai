import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ArrowLeft, ChevronRight, Search, X } from '../../icons';
import { Button } from '../button/button';
import { CommandDialog } from '../command/command-dialog';
import { CommandDialogPopup } from '../command/command-dialog-popup';
import { CommandPanel } from '../command/command-panel';
import { Input } from '../input/input';
import { ScrollArea } from '../scroll-area/scroll-area';
import { CommandPaletteFooterBar } from './command-palette-footer';
import { CommandPaletteListView } from './command-palette-list-view';
import type { CommandPaletteGroup, CommandPaletteLabels } from './command-palette-types';
import { useCommandPaletteState } from './use-command-palette-state';

export type {
  CommandPaletteGroup,
  CommandPaletteItem,
  CommandPaletteItemKind,
  CommandPaletteLabels,
} from './command-palette-types';

const EMPTY_GROUPS: readonly CommandPaletteGroup[] = [];

function resolvePaletteCopy(options: {
  readonly currentView?: { readonly title: string; readonly placeholder?: string };
  readonly commandOnly: boolean;
  readonly labels?: CommandPaletteLabels;
  readonly placeholder?: string;
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
}) {
  const { currentView, commandOnly, labels, placeholder, emptyTitle, emptyDescription } = options;
  const effectivePlaceholder = currentView
    ? (currentView.placeholder ?? currentView.title)
    : commandOnly && labels?.commandModePlaceholder
      ? labels.commandModePlaceholder
      : (labels?.placeholder ?? placeholder ?? '');
  const resolvedEmptyTitle =
    commandOnly && labels?.commandModeEmptyTitle
      ? labels.commandModeEmptyTitle
      : (labels?.emptyTitle ?? emptyTitle);
  const resolvedEmptyDescription =
    commandOnly && labels?.commandModeEmptyDescription
      ? labels.commandModeEmptyDescription
      : (labels?.emptyDescription ?? emptyDescription);
  return { effectivePlaceholder, resolvedEmptyTitle, resolvedEmptyDescription };
}

export interface WorkspaceCommandPaletteProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly groups?: readonly CommandPaletteGroup[];
  readonly searchGroups?: readonly CommandPaletteGroup[];
  readonly labels?: CommandPaletteLabels;
  readonly placeholder?: string;
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
  readonly initialQuery?: string;
  readonly initialSubmenuId?: string;
}

export const WorkspaceCommandPalette = memo(function WorkspaceCommandPalette({
  open,
  onOpenChange,
  groups = EMPTY_GROUPS,
  searchGroups,
  labels,
  placeholder,
  emptyTitle,
  emptyDescription,
  initialQuery = '',
  initialSubmenuId,
}: WorkspaceCommandPaletteProps) {
  const state = useCommandPaletteState({
    open,
    onOpenChange,
    groups,
    searchGroups,
    initialQuery,
    initialSubmenuId,
  });

  const handlePreventBlur = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
  });

  const { effectivePlaceholder, resolvedEmptyTitle, resolvedEmptyDescription } = resolvePaletteCopy(
    {
      currentView: state.currentView,
      commandOnly: state.filtered.commandOnly,
      labels,
      placeholder,
      emptyTitle,
      emptyDescription,
    },
  );

  const hasGroups = state.filtered.groups.length > 0;
  const hasSelectableItems = state.filtered.flatItems.some((item) => !item.disabled);

  return (
    <CommandDialog open={open} onOpenChange={state.handleDialogOpenChange}>
      <CommandDialogPopup
        aria-label={effectivePlaceholder || 'Command palette'}
        className="overflow-hidden"
        data-command-palette="true"
      >
        <div
          data-slot="workspace-command-palette"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex items-center gap-2 border-b border-foreground/7 px-4 py-2">
            {state.currentView ? (
              <Button
                variant="ghost-muted"
                size="icon-xs"
                className="-ms-1 shrink-0"
                aria-label={labels?.back ?? 'Back'}
                onMouseDown={handlePreventBlur}
                onClick={state.handlePopView}
              >
                <ArrowLeft className="size-4" />
              </Button>
            ) : (
              <Search className="size-4 shrink-0 text-icon-muted" aria-hidden />
            )}
            {state.viewStack.length > 0 ? (
              <div
                data-slot="command-palette-breadcrumbs"
                className="flex max-w-44 shrink-0 items-center gap-1 overflow-hidden"
              >
                {state.viewStack.map((view, index) => (
                  <span key={view.id} className="inline-flex min-w-0 items-center gap-1">
                    {index > 0 ? (
                      <ChevronRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                    ) : null}
                    <span className="truncate rounded-md bg-foreground/6 px-1.5 py-0.5 text-xs font-medium text-foreground">
                      {view.title}
                    </span>
                  </span>
                ))}
              </div>
            ) : null}
            <Input
              ref={state.inputRef}
              unstyled
              nativeInput
              autoFocus
              role="combobox"
              aria-expanded={open && hasGroups}
              aria-controls={hasGroups ? 'workspace-command-palette-list' : undefined}
              aria-activedescendant={
                state.effectiveActiveId ? `cmd-opt-${state.effectiveActiveId}` : undefined
              }
              value={state.query}
              onChange={state.handleInputChange}
              onKeyDown={state.handleKeyDown}
              placeholder={effectivePlaceholder}
              aria-label={effectivePlaceholder}
              className="h-8 min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-placeholder focus:outline-none"
            />
            {state.query ? (
              <Button
                variant="ghost-muted"
                size="icon-micro"
                aria-label={labels?.clear ?? 'Clear'}
                onMouseDown={handlePreventBlur}
                onClick={state.handleClear}
              >
                <X className="size-3.5" />
              </Button>
            ) : null}
          </div>
          <CommandPanel className="flex min-h-0 flex-1 flex-col">
            <ScrollArea scrollFade className="min-h-0 flex-1">
              <CommandPaletteListView
                groups={state.filtered.groups}
                searchText={state.filtered.searchText}
                activeId={state.effectiveActiveId}
                emptyTitle={resolvedEmptyTitle}
                emptyDescription={resolvedEmptyDescription}
                onHighlight={state.setActiveId}
                onActivate={state.handleActivateItem}
              />
            </ScrollArea>
          </CommandPanel>
          <CommandPaletteFooterBar
            inSubmenu={state.viewStack.length > 0}
            hasItems={hasSelectableItems}
            labels={labels}
          />
        </div>
      </CommandDialogPopup>
    </CommandDialog>
  );
});
