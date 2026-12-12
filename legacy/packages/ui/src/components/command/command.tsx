import { Command as Primitive } from 'cmdk';
import { type FocusEvent, type KeyboardEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import { ArrowLeft, Search } from '../../icons';
import { cn } from '../../lib/cn';
import { Spinner } from '../spinner/spinner';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import type { SearchableCommandOption } from './command-item-row';
import { useIsolateCmdkActionKeys } from './command-key-guard';
import { CommandListContent } from './command-list-content';
import type { CommandProps } from './command-types';
import { useCommandActiveOption } from './use-command-active-option';

export type { CommandOption, CommandProps } from './command-types';

export const Command = memo(function Command({
  options,
  onSelect,
  label,
  placeholder,
  searchHint,
  emptyText,
  emptyContent,
  selectedValue,
  selectedValues,
  selectionIndicatorPosition = 'start',
  autoFocus,
  searchValue,
  onSearchChange,
  shouldFilter,
  loading = false,
  loadingText,
  onBack,
  backLabel,
  listFooter,
  shortcutVariant = 'kbd',
  iconAlign = 'center',
  density = 'default',
}: CommandProps) {
  const compact = density === 'compact';
  const t = useTranslator(uiMessages);
  const resolvedLoadingText = loadingText ?? t('loading');
  const resolvedBackLabel = backLabel ?? t('commandDialogBack');
  const resolvedEmptyText = emptyText ?? t('noMatchingResults');
  const { inputRef, listRef, setListRef } = useCommandActiveOption();
  const listFooterRef = useIsolateCmdkActionKeys(Boolean(listFooter));
  const [pointerLeft, setPointerLeft] = useState(false);
  const showActiveHighlight = usePersistCallback(() => setPointerLeft(false));
  const hideActiveHighlight = usePersistCallback(() => setPointerLeft(true));
  const handleRootBlur = usePersistCallback((event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setPointerLeft(true);
    }
  });
  const showSelectionIndicator = selectedValue !== undefined || selectedValues !== undefined;
  const selectedSet = useMemo(
    () => (selectedValues ? new Set(selectedValues) : undefined),
    [selectedValues],
  );
  const filterLocally = shouldFilter ?? onSearchChange === undefined;
  const trailingItems = useMemo(
    () => options.filter((option) => option.trailing !== undefined),
    [options],
  );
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

  const stopCmdkActionKeys = usePersistCallback((event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Enter' || event.key === 'Home' || event.key === 'End') {
      event.stopPropagation();
    }
  });

  const handleInputKeyDown = usePersistCallback((event: KeyboardEvent<HTMLInputElement>) => {
    setPointerLeft(false);
    if (
      onBack &&
      event.key === 'Backspace' &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.shiftKey &&
      !event.repeat &&
      !event.nativeEvent.isComposing &&
      event.currentTarget.value === ''
    ) {
      event.preventDefault();
      onBack();
    }
  });

  return (
    <TooltipProvider>
      <Primitive
        label={label}
        loop
        defaultValue={selectedValue}
        shouldFilter={filterLocally}
        onBlur={handleRootBlur}
        data-slot="command"
        className="flex min-h-0 min-w-0 flex-col text-card-foreground"
      >
        <div
          data-slot="command-search"
          className={cn(
            'flex shrink-0 items-center ring-shadow-divider-bottom px-3 pb-px text-muted-foreground',
            compact ? 'h-8.5 gap-2 bg-transparent' : 'gap-2.5 bg-input',
          )}
        >
          {onBack ? (
            <button
              type="button"
              data-slot="command-back"
              aria-label={resolvedBackLabel}
              onClick={onBack}
              onKeyDown={stopCmdkActionKeys}
              className="-mx-1 flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground motion-safe:transition-colors hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <ArrowLeft size={15} aria-hidden="true" />
            </button>
          ) : (
            <span className="flex size-4 shrink-0 items-center justify-center">
              {loading ? (
                <Spinner size="sm" />
              ) : (
                <Search size={compact ? 13 : 15} aria-hidden="true" />
              )}
            </span>
          )}
          <Primitive.Input
            ref={inputRef}
            autoFocus={autoFocus}
            value={searchValue}
            onValueChange={onSearchChange}
            onKeyDown={handleInputKeyDown}
            placeholder={placeholder ?? t('searchPlaceholder')}
            className={cn(
              'w-full min-w-0 bg-transparent text-foreground caret-accent outline-none focus:outline-none focus-visible:outline-none max-sm:text-section',
              compact
                ? 'h-full text-caption placeholder:text-muted-foreground/80'
                : 'h-(--baton-control-height-lg) text-body placeholder:text-dim-foreground',
            )}
          />
          {searchHint &&
            (typeof searchHint === 'string' ? (
              <span className="shrink-0 font-mono text-micro text-muted-foreground">
                {searchHint}
              </span>
            ) : (
              <span className="inline-flex shrink-0 items-center">{searchHint}</span>
            ))}
        </div>
        <CommandListContent
          listRef={listRef}
          setListRef={setListRef}
          options={options}
          trailingItems={trailingItems}
          groups={groups}
          loading={loading}
          resolvedLoadingText={resolvedLoadingText}
          emptyContent={emptyContent}
          resolvedEmptyText={resolvedEmptyText}
          selectedValue={selectedValue}
          selectedSet={selectedSet}
          showSelectionIndicator={showSelectionIndicator}
          selectionIndicatorPosition={selectionIndicatorPosition}
          shortcutVariant={shortcutVariant}
          iconAlign={iconAlign}
          density={density}
          selectedLabel={t('selected')}
          pointerLeft={pointerLeft}
          onPointerMove={showActiveHighlight}
          onPointerLeave={hideActiveHighlight}
          onSelect={onSelect}
        />
        {listFooter && (
          <div
            ref={listFooterRef}
            data-slot="command-list-footer"
            className="flex h-11 shrink-0 items-center ring-shadow-divider-top px-2 pt-px"
          >
            {listFooter}
          </div>
        )}
      </Primitive>
    </TooltipProvider>
  );
});
