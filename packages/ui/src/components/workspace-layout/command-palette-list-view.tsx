import { memo } from 'react';
import { CommandPanel } from '../command/command-panel';
import { Empty } from '../empty/empty';
import { EmptyDescription } from '../empty/empty-description';
import { EmptyTitle } from '../empty/empty-title';
import type { FilteredCommandGroup } from './command-palette-matcher';
import { CommandPaletteRow } from './command-palette-row';
import type { CommandPaletteItem } from './command-palette-types';

export interface CommandPaletteListViewProps {
  readonly groups: readonly FilteredCommandGroup[];
  readonly searchText: string;
  readonly activeId?: string;
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
  readonly onHighlight: (id: string) => void;
  readonly onActivate: (item: CommandPaletteItem) => void;
}

export const CommandPaletteListView = memo(function CommandPaletteListView({
  groups,
  searchText,
  activeId,
  emptyTitle,
  emptyDescription,
  onHighlight,
  onActivate,
}: CommandPaletteListViewProps) {
  return (
    <CommandPanel className="flex min-h-0 flex-1 flex-col">
      {groups.length > 0 ? (
        <div
          id="workspace-command-palette-list"
          role="listbox"
          className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2"
        >
          {groups.map((group) => (
            <div key={group.id} className="flex flex-col gap-0.5">
              <div className="px-2.5 py-1 text-xs font-medium text-muted-foreground">
                {group.label}
              </div>
              {group.items.map((item) => (
                <CommandPaletteRow
                  key={item.id}
                  item={item}
                  optionId={`cmd-opt-${item.id}`}
                  query={searchText}
                  active={activeId === item.id}
                  onHighlight={onHighlight}
                  onActivate={onActivate}
                />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <Empty className="py-10">
          <EmptyTitle>{emptyTitle}</EmptyTitle>
          <EmptyDescription>{emptyDescription}</EmptyDescription>
        </Empty>
      )}
    </CommandPanel>
  );
});
