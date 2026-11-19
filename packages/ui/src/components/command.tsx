import { Command as Primitive } from 'cmdk';
import { memo, useMemo } from 'react';
import { Check, Search } from '../icons';
import { Kbd } from './kbd';

export interface CommandOption {
  value: string;
  label: string;
  description?: string;
  keywords?: string[];
  shortcut?: string;
  group?: string;
  disabled?: boolean;
}

interface CommandProps {
  options: readonly CommandOption[];
  onSelect: (value: string) => void;
  label: string;
  placeholder?: string;
  emptyText?: string;
  selectedValue?: string;
  autoFocus?: boolean;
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
    <Primitive label={label} loop data-slot="command" className="min-w-0 text-card-foreground">
      <div className="flex items-center gap-2 border-b border-border px-3 text-muted-foreground">
        <Search size={14} aria-hidden="true" className="shrink-0" />
        <Primitive.Input
          autoFocus={autoFocus}
          placeholder={placeholder}
          className="h-(--baton-control-height-lg) w-full min-w-0 bg-transparent text-label text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>
      <Primitive.List className="baton-scrollbar max-h-60 overflow-y-auto overscroll-contain p-1">
        <Primitive.Empty className="p-3 text-center text-label text-muted-foreground">
          {emptyText}
        </Primitive.Empty>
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
                <div className="min-w-0 flex-1">
                  <div>{item.label}</div>
                  {item.description && (
                    <div className="text-caption text-muted-foreground">{item.description}</div>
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
