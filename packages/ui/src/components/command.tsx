import { Command as Primitive } from 'cmdk';
import { memo, type ReactNode, useMemo } from 'react';
import { Check, Search } from '../icons';
import { Kbd } from './kbd';
import { Spinner } from './spinner';

export interface CommandOption {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  keywords?: string[];
  shortcut?: string;
  group?: string;
  disabled?: boolean;
}

export interface CommandProps {
  options: readonly CommandOption[];
  onSelect: (value: string) => void;
  label: string;
  placeholder?: string;
  emptyText?: string;
  selectedValue?: string;
  autoFocus?: boolean;
  search?: string;
  onSearchChange?: (search: string) => void;
  shouldFilter?: boolean;
  loading?: boolean;
  loadingText?: string;
}

interface SearchableCommandOption extends CommandOption {
  searchTerms: string[];
}

export const Command = memo(function Command({
  options,
  onSelect,
  label,
  placeholder = '搜索…',
  emptyText = '没有匹配结果',
  selectedValue,
  autoFocus,
  search,
  onSearchChange,
  shouldFilter,
  loading = false,
  loadingText = '搜索中…',
}: CommandProps) {
  const groups = useMemo(() => {
    const result = new Map<string | undefined, SearchableCommandOption[]>();
    for (const option of options) {
      const group = result.get(option.group);
      const searchable = { ...option, searchTerms: [option.label, ...(option.keywords ?? [])] };
      if (group) {
        group.push(searchable);
      } else {
        result.set(option.group, [searchable]);
      }
    }
    return result;
  }, [options]);

  return (
    <Primitive
      label={label}
      loop
      shouldFilter={shouldFilter}
      data-slot="command"
      className="flex min-h-0 min-w-0 flex-col text-card-foreground"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 text-muted-foreground">
        {loading ? (
          <Spinner size="sm" />
        ) : (
          <Search size={14} aria-hidden="true" className="shrink-0" />
        )}
        <Primitive.Input
          autoFocus={autoFocus}
          value={search}
          onValueChange={onSearchChange}
          placeholder={placeholder}
          className="h-(--baton-control-height-lg) w-full min-w-0 bg-transparent text-label text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>
      <Primitive.List className="baton-scrollbar max-h-60 overflow-y-auto overscroll-contain p-1">
        {loading ? (
          <Primitive.Loading className="p-3 text-center text-label text-muted-foreground">
            {loadingText}
          </Primitive.Loading>
        ) : (
          <Primitive.Empty className="p-3 text-center text-label text-muted-foreground">
            {emptyText}
          </Primitive.Empty>
        )}
        {[...groups].map(([group, items]) => (
          <Primitive.Group
            heading={group}
            key={group ?? ''}
            className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-caption [&_[cmdk-group-heading]]:text-muted-foreground"
          >
            {items.map((item) => (
              <Primitive.Item
                key={item.value}
                value={item.value}
                keywords={item.searchTerms}
                onSelect={onSelect}
                disabled={item.disabled}
                data-current={item.value === selectedValue || undefined}
                className="flex min-h-8 cursor-default items-center gap-2 rounded-md px-2 py-1 text-label data-disabled:opacity-50 data-selected:bg-muted data-[current=true]:bg-selection data-[current=true]:font-medium data-[current=true]:data-selected:bg-selection-hover"
              >
                {selectedValue !== undefined && (
                  <span className="w-4 shrink-0">
                    {item.value === selectedValue && <Check size={14} aria-label="已选择" />}
                  </span>
                )}
                {item.icon && (
                  <span
                    aria-hidden="true"
                    className="shrink-0 text-muted-foreground [&>svg]:size-4"
                  >
                    {item.icon}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate" title={item.label}>
                    {item.label}
                  </div>
                  {item.description && (
                    <div
                      className="truncate text-caption text-muted-foreground"
                      title={item.description}
                    >
                      {item.description}
                    </div>
                  )}
                </div>
                {item.shortcut && <Kbd>{item.shortcut}</Kbd>}
              </Primitive.Item>
            ))}
          </Primitive.Group>
        ))}
      </Primitive.List>
    </Primitive>
  );
});
