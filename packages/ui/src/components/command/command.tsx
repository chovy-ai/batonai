import { Command as Primitive } from 'cmdk';
import { memo, type ReactNode, useMemo } from 'react';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { Check, Search } from '../../icons';
import type { ShortcutKey } from '../../lib/shortcut';
import { Kbd } from '../kbd/kbd';
import { Spinner } from '../spinner/spinner';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import { TruncatedText } from '../truncated-text/truncated-text';
import { useCommandActiveOption } from './use-command-active-option';

export interface CommandOption {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  keywords?: string[];
  shortcut?: string | readonly ShortcutKey[];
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
  selectedValues?: readonly string[];
  selectionIndicatorPosition?: 'start' | 'end';
  autoFocus?: boolean;
  /** Controlled search query for async or external filtering. */
  searchValue?: string;
  /** Called whenever the search input changes. */
  onSearchChange?: (value: string) => void;
  /** Enables local cmdk filtering; defaults to false when onSearchChange is provided. */
  shouldFilter?: boolean;
  loading?: boolean;
  loadingText?: string;
  searchTrailing?: ReactNode;
}

interface SearchableCommandOption extends CommandOption {
  searchTerms: string[];
}

export const Command = memo(function Command({
  options,
  onSelect,
  label,
  placeholder,
  emptyText,
  selectedValue,
  selectedValues,
  selectionIndicatorPosition = 'start',
  autoFocus,
  searchValue,
  onSearchChange,
  shouldFilter,
  loading = false,
  loadingText,
  searchTrailing,
}: CommandProps) {
  const t = useTranslator(uiMessages);
  const resolvedLoadingText = loadingText ?? t('loading');
  const { inputRef, listRef } = useCommandActiveOption();
  const showSelectionIndicator = selectedValue !== undefined || selectedValues !== undefined;
  const selectedSet = useMemo(
    () => (selectedValues ? new Set(selectedValues) : undefined),
    [selectedValues],
  );
  const filterLocally = shouldFilter ?? onSearchChange === undefined;
  const groups = useMemo(() => {
    void t;
    const result = new Map<string | undefined, SearchableCommandOption[]>();
    for (const option of options) {
      const searchable = { ...option, searchTerms: [option.label, ...(option.keywords ?? [])] };
      const group = result.get(option.group) ?? [];
      group.push(searchable);
      result.set(option.group, group);
    }
    return result;
  }, [options, t]);

  return (
    <TooltipProvider>
      <Primitive
        label={label}
        loop
        shouldFilter={filterLocally}
        data-slot="command"
        className="flex min-h-0 min-w-0 flex-col text-card-foreground"
      >
        <div
          data-slot="command-search"
          className="flex shrink-0 items-center gap-2 border-b border-divider bg-transparent px-3 text-muted-foreground"
        >
          <span className="flex size-3.5 shrink-0 items-center justify-center">
            {loading ? <Spinner size="sm" /> : <Search size={13} aria-hidden="true" />}
          </span>
          <Primitive.Input
            ref={inputRef}
            autoFocus={autoFocus}
            value={searchValue}
            onValueChange={onSearchChange}
            placeholder={placeholder ?? t('searchPlaceholder')}
            className="h-8.5 w-full min-w-0 bg-transparent text-caption text-foreground outline-none placeholder:text-muted-foreground max-sm:text-section"
          />
          {searchTrailing && <span className="shrink-0">{searchTrailing}</span>}
        </div>
        <Primitive.List
          ref={listRef}
          aria-busy={loading || undefined}
          className="baton-scrollbar max-h-60 overflow-y-auto overscroll-contain p-1"
        >
          {loading && options.length === 0 ? (
            <Primitive.Loading
              label={resolvedLoadingText}
              className="p-3 text-center text-caption text-muted-foreground"
            >
              <span className="inline-flex items-center justify-center gap-2">
                <Spinner size="sm" />
                <span>{resolvedLoadingText}</span>
              </span>
            </Primitive.Loading>
          ) : (
            !loading && (
              <Primitive.Empty className="p-3 text-center text-caption text-muted-foreground">
                {emptyText ?? t('noMatchingResults')}
              </Primitive.Empty>
            )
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
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-1.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-micro [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {items.map((item) => {
                const isSelected = selectedSet
                  ? selectedSet.has(item.value)
                  : item.value === selectedValue;
                const selectionIndicator = showSelectionIndicator &&
                  (isSelected || selectionIndicatorPosition === 'start' || !item.shortcut) && (
                    <span className="flex w-3.5 shrink-0 items-center justify-center text-foreground">
                      {isSelected && <Check size={12} aria-label={t('selected')} />}
                    </span>
                  );
                return (
                  <Primitive.Item
                    key={item.value}
                    value={item.value}
                    keywords={item.searchTerms}
                    onSelect={onSelect}
                    disabled={item.disabled}
                    data-current={isSelected || undefined}
                    className="flex min-h-7 cursor-default items-center gap-2 rounded-md px-2 py-1 text-caption data-[disabled=true]:opacity-50 data-[selected=true]:bg-selection data-[current=true]:bg-selection data-[current=true]:font-medium data-[current=true]:data-[selected=true]:bg-selection-hover max-sm:text-section forced-colors:data-[selected=true]:-outline-offset-2 forced-colors:data-[selected=true]:outline-2"
                  >
                    {selectionIndicatorPosition === 'start' && selectionIndicator}
                    {item.icon && (
                      <span
                        aria-hidden="true"
                        className="flex shrink-0 items-center justify-center text-muted-foreground [&>svg]:size-3.5"
                      >
                        {item.icon}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <TruncatedText text={item.label} focusable={false} />
                      {item.description && (
                        <div className="text-micro text-muted-foreground">
                          <TruncatedText text={item.description} focusable={false} />
                        </div>
                      )}
                    </div>
                    {selectionIndicatorPosition === 'end' && selectionIndicator}
                    {item.shortcut &&
                      (typeof item.shortcut === 'string' ? (
                        item.shortcut.trim() && <Kbd appearance="plain">{item.shortcut}</Kbd>
                      ) : (
                        <Kbd keys={item.shortcut} appearance="plain" />
                      ))}
                  </Primitive.Item>
                );
              })}
            </Primitive.Group>
          ))}
        </Primitive.List>
      </Primitive>
    </TooltipProvider>
  );
});
