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
  /** Shows a loading indicator while async results are being fetched. */
  loading?: boolean;
  /** Status label displayed while loading with no options. */
  loadingText?: string;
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
      const group = result.get(option.group);
      const searchable = { ...option, searchTerms: [option.label, ...(option.keywords ?? [])] };
      if (group) {
        group.push(searchable);
      } else {
        result.set(option.group, [searchable]);
      }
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
          className="flex shrink-0 items-center gap-2 border-b border-border bg-input px-3 text-muted-foreground"
        >
          <span className="flex size-3.5 shrink-0 items-center justify-center">
            {loading ? <Spinner size="sm" /> : <Search size={14} aria-hidden="true" />}
          </span>
          <Primitive.Input
            ref={inputRef}
            autoFocus={autoFocus}
            value={searchValue}
            onValueChange={onSearchChange}
            placeholder={placeholder ?? t('searchPlaceholder')}
            className="h-(--baton-control-height-lg) w-full min-w-0 bg-transparent text-body text-foreground outline-none placeholder:text-muted-foreground max-sm:text-section"
          />
        </div>
        <Primitive.List
          ref={listRef}
          aria-busy={loading || undefined}
          className="baton-scrollbar max-h-60 overflow-y-auto overscroll-contain p-1"
        >
          {loading && options.length === 0 ? (
            <Primitive.Loading
              label={resolvedLoadingText}
              className="p-3 text-center text-label text-muted-foreground"
            >
              <span className="inline-flex items-center justify-center gap-2">
                <Spinner size="sm" />
                <span>{resolvedLoadingText}</span>
              </span>
            </Primitive.Loading>
          ) : (
            !loading && (
              <Primitive.Empty className="p-3 text-center text-label text-muted-foreground">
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
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1 [&_[cmdk-group-heading]]:text-caption [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground"
            >
              {items.map((item) => {
                const isSelected = selectedSet
                  ? selectedSet.has(item.value)
                  : item.value === selectedValue;
                const selectionIndicator = showSelectionIndicator && (
                  <span className="w-4 shrink-0">
                    {isSelected && <Check size={14} aria-label={t('selected')} />}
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
                    className="flex min-h-8 cursor-default items-center gap-2 rounded-md px-2 py-1 text-body data-[disabled=true]:opacity-50 data-[selected=true]:bg-selection data-[current=true]:bg-selection data-[current=true]:font-medium data-[current=true]:data-[selected=true]:bg-selection-hover max-sm:text-section forced-colors:data-[selected=true]:-outline-offset-2 forced-colors:data-[selected=true]:outline-2"
                  >
                    {selectionIndicatorPosition === 'start' && selectionIndicator}
                    {item.icon && (
                      <span
                        aria-hidden="true"
                        className="shrink-0 text-muted-foreground [&>svg]:size-4"
                      >
                        {item.icon}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <TruncatedText text={item.label} focusable={false} />
                      {item.description && (
                        <div className="text-caption text-muted-foreground">
                          <TruncatedText text={item.description} focusable={false} />
                        </div>
                      )}
                    </div>
                    {item.shortcut &&
                      (typeof item.shortcut === 'string' ? (
                        item.shortcut.trim() && <Kbd>{item.shortcut}</Kbd>
                      ) : (
                        <Kbd keys={item.shortcut} />
                      ))}
                    {selectionIndicatorPosition === 'end' && selectionIndicator}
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
