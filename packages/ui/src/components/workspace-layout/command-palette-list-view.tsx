import { memo } from 'react';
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
  if (groups.length === 0) {
    return (
      <div
        data-slot="command-palette-empty"
        className="flex flex-col items-center justify-center gap-1.5 px-4 py-10 text-center"
      >
        {emptyTitle ? (
          <p className="text-sm font-medium text-muted-foreground">{emptyTitle}</p>
        ) : null}
        {emptyDescription ? (
          <p className="max-w-xs text-xs text-muted-foreground">{emptyDescription}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div id="workspace-command-palette-list" role="listbox" className="flex flex-col gap-1.5 p-2">
      {groups.map((group) => {
        const headingId = group.label ? `cmd-group-${group.id}` : undefined;
        return (
          <div key={group.id} data-slot="command-palette-group" className="flex flex-col gap-0.5">
            {group.label ? (
              <div
                id={headingId}
                data-slot="command-group-label"
                className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
              >
                {group.label}
              </div>
            ) : null}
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
        );
      })}
    </div>
  );
});
