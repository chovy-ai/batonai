import { memo } from 'react';
import { ArrowLeft, Search, X } from '../../icons';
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

  const effectivePlaceholder = state.currentView
    ? (state.currentView.placeholder ?? state.currentView.title)
    : state.filtered.commandOnly && labels?.commandModePlaceholder
      ? labels.commandModePlaceholder
      : (labels?.placeholder ?? placeholder ?? '');

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandDialogPopup aria-label={effectivePlaceholder || 'Command palette'}>
        <div
          data-slot="workspace-command-palette"
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex items-center gap-2 px-3 py-2">
            {state.currentView ? (
              <Button
                variant="ghost-muted"
                size="icon-xs"
                aria-label={labels?.back ?? 'Back'}
                onClick={state.handlePopView}
              >
                <ArrowLeft className="size-4" />
              </Button>
            ) : (
              <Search className="size-4 shrink-0 text-icon-muted" aria-hidden />
            )}
            <Input
              ref={state.inputRef}
              unstyled
              nativeInput
              autoFocus
              role="combobox"
              aria-expanded={open}
              aria-controls="workspace-command-palette-list"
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
                aria-label={labels?.close ?? 'Clear'}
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
                emptyTitle={labels?.emptyTitle ?? emptyTitle}
                emptyDescription={labels?.emptyDescription ?? emptyDescription}
                onHighlight={state.setActiveId}
                onActivate={state.handleActivateItem}
              />
            </ScrollArea>
          </CommandPanel>
          <CommandPaletteFooterBar inSubmenu={state.viewStack.length > 0} labels={labels} />
        </div>
      </CommandDialogPopup>
    </CommandDialog>
  );
});
