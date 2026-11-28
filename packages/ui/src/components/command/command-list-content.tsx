import { Command as Primitive, useCommandState } from 'cmdk';
import { memo, type ReactNode, type RefObject } from 'react';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';
import { CommandItemRow, type SearchableCommandOption } from './command-item-row';
import { useIsolateCmdkActionKeys } from './command-key-guard';
import { CommandTrailingLayer } from './command-trailing-layer';
import type { CommandOption } from './command-types';

export interface CommandListContentProps {
  readonly listRef: RefObject<HTMLDivElement | null>;
  readonly setListRef: (node: HTMLDivElement | null) => void;
  readonly options: readonly CommandOption[];
  readonly trailingItems: readonly CommandOption[];
  readonly groups: ReadonlyMap<string | undefined, readonly SearchableCommandOption[]>;
  readonly loading: boolean;
  readonly resolvedLoadingText: string;
  readonly emptyContent?: ReactNode;
  readonly resolvedEmptyText: string;
  readonly selectedValue?: string;
  readonly selectedSet?: ReadonlySet<string>;
  readonly showSelectionIndicator: boolean;
  readonly selectionIndicatorPosition: 'start' | 'end' | 'inline';
  readonly shortcutVariant: 'kbd' | 'plain' | 'palette';
  readonly iconAlign: 'center' | 'start';
  readonly density: 'default' | 'compact';
  readonly selectedLabel: string;
  readonly pointerLeft?: boolean;
  readonly onPointerMove?: () => void;
  readonly onPointerLeave?: () => void;
  readonly onSelect: (value: string) => void;
}

export const CommandListContent = memo(function CommandListContent({
  listRef,
  setListRef,
  options,
  trailingItems,
  groups,
  loading,
  resolvedLoadingText,
  emptyContent,
  resolvedEmptyText,
  selectedValue,
  selectedSet,
  showSelectionIndicator,
  selectionIndicatorPosition,
  shortcutVariant,
  iconAlign,
  density,
  selectedLabel,
  pointerLeft = false,
  onPointerMove,
  onPointerLeave,
  onSelect,
}: CommandListContentProps) {
  const filteredCount = useCommandState((state) => state.filtered.count);
  const showEmpty = !loading && filteredCount === 0;
  const hasTrailing = trailingItems.length > 0;
  const emptyRef = useIsolateCmdkActionKeys(showEmpty);

  const listNode = (
    <Primitive.List
      ref={setListRef}
      aria-busy={loading || undefined}
      data-empty={showEmpty || undefined}
      data-viewport-scroll={hasTrailing || undefined}
      className={cn(
        !hasTrailing && 'baton-scrollbar max-h-60 overflow-y-auto overscroll-contain',
        showEmpty ? 'p-0' : density === 'compact' ? 'pt-1.25 pr-2.25 pb-1 pl-1.25' : 'p-1',
      )}
    >
      {loading && options.length === 0 && (
        <Primitive.Loading
          label={resolvedLoadingText}
          className="p-3 text-center text-label text-muted-foreground"
        >
          <span className="inline-flex items-center justify-center gap-2">
            <Spinner size="sm" />
            <span>{resolvedLoadingText}</span>
          </span>
        </Primitive.Loading>
      )}
      {loading && options.length > 0 && (
        <span role="status" className="sr-only">
          {resolvedLoadingText}
        </span>
      )}
      {[...groups].map(([group, items]) => (
        <Primitive.Group
          heading={group}
          key={group ?? ''}
          className={cn(
            density === 'compact'
              ? '[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-1 [&_[cmdk-group-heading]]:pb-0.5 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:leading-tight [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-items]]:grid [&_[cmdk-group-items]]:gap-0.5'
              : '[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-1.5 [&_[cmdk-group-heading]]:pb-1.5 [&_[cmdk-group-heading]]:text-micro [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground',
          )}
        >
          {items.map((item) => (
            <CommandItemRow
              key={item.value}
              item={item}
              isSelected={selectedSet ? selectedSet.has(item.value) : item.value === selectedValue}
              showSelectionIndicator={showSelectionIndicator}
              selectionIndicatorPosition={selectionIndicatorPosition}
              shortcutVariant={shortcutVariant}
              iconAlign={iconAlign}
              density={density}
              selectedLabel={selectedLabel}
              onSelect={onSelect}
            />
          ))}
        </Primitive.Group>
      ))}
    </Primitive.List>
  );

  return (
    <>
      <div
        data-slot="command-list-viewport"
        data-scrollable={hasTrailing || undefined}
        data-pointer-left={pointerLeft || undefined}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        className={cn(
          'group/command-list',
          hasTrailing
            ? 'baton-scrollbar relative max-h-60 overflow-y-auto overscroll-contain'
            : 'flex min-h-0 flex-col',
        )}
      >
        {listNode}
        {hasTrailing && <CommandTrailingLayer listRef={listRef} items={trailingItems} />}
      </div>
      {showEmpty && (
        <div
          ref={emptyRef}
          data-slot="command-empty"
          className={cn('text-center text-label text-muted-foreground', !emptyContent && 'p-3')}
        >
          {emptyContent ?? resolvedEmptyText}
        </div>
      )}
    </>
  );
});
