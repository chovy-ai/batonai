import { type MouseEvent, memo, useEffect, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { uiMessages } from '../../i18n/ui-messages';
import { useTranslator } from '../../i18n/use-i18n';
import type { ShortcutKey } from '../../lib/shortcut';
import { Button } from '../button/button';
import { Command } from '../command/command';
import { ComposerModelFooter } from './composer-model-footer';
import { ComposerModelProviderRail } from './composer-model-provider-rail';
import { ComposerModelTuning } from './composer-model-tuning';
import type { ComposerModelOption, ComposerModelSelection } from './conversation-composer-types';

const modelQuickShortcuts: readonly (readonly ShortcutKey[])[] = ['1', '2', '3', '4', '5'].map(
  (digit) => ['Mod', digit] as const,
);

export const ComposerModelPanel = memo(function ComposerModelPanel({
  selection,
  model,
  effort,
  open = true,
}: {
  selection: ComposerModelSelection;
  model?: ComposerModelOption;
  effort?: string;
  open?: boolean;
}) {
  const t = useTranslator(uiMessages);
  const { providers, value, onValueChange, onBrowseProvider, contextWindows } = selection;
  const [providerFilter, setProviderFilter] = useState<string>();
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);
  const effortRef = useRef<HTMLDivElement>(null);
  const activeKey = JSON.stringify([value.providerId, value.modelId]);

  const provider =
    providers.find(({ id }) => id === providerFilter) ??
    providers.find(({ id }) => id === value.providerId) ??
    providers[0];
  const providerModels = useMemo(
    () =>
      provider?.models.map((option, index) => ({
        key: JSON.stringify([provider.id, option.id]),
        option,
        hidden: Boolean(option.hiddenByDefault) || index >= modelQuickShortcuts.length,
      })) ?? [],
    [provider],
  );
  const searching = search.trim().length > 0;
  const showMore = providerModels.some(({ key, hidden }) => hidden && key !== activeKey);
  const visibleModels = useMemo(
    () =>
      providerModels.filter(
        ({ key, hidden }) => expanded || searching || !hidden || key === activeKey,
      ),
    [activeKey, expanded, providerModels, searching],
  );
  const options = useMemo(
    () =>
      visibleModels.map(({ key, option }, index) => ({
        value: key,
        label: option.label,
        inlineHint:
          option.shortLabel !== option.label
            ? option.shortLabel?.replace(/^Claude\s+/i, '')
            : undefined,
        icon: provider?.icon,
        keywords: provider ? [provider.label] : undefined,
        shortcut: !searching ? modelQuickShortcuts[index] : undefined,
        disabled: option.disabled,
      })),
    [provider, searching, visibleModels],
  );
  const selectProvider = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const providerId = event.currentTarget.dataset.providerId;
    setProviderFilter(providerId);
    setExpanded(false);
    if (providerId) {
      onBrowseProvider?.(providerId);
    }
  });
  const toggleExpanded = usePersistCallback(() => setExpanded((current) => !current));
  const selectModel = usePersistCallback((key: string) => {
    const entry = providerModels.find((candidate) => candidate.key === key);
    if (!provider || !entry || entry.option.disabled) {
      return;
    }
    const levels = entry.option.efforts;
    const nextEffort =
      levels?.find((level) => level.value === effort)?.value ??
      levels?.find((level) => level.value === entry.option.defaultEffort)?.value ??
      levels?.[0]?.value;
    if (key !== activeKey) {
      onValueChange({
        providerId: provider.id,
        modelId: entry.option.id,
        ...(nextEffort === undefined ? {} : { effort: nextEffort }),
      });
    }
    if (levels?.length) {
      window.requestAnimationFrame(() =>
        effortRef.current
          ?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
          ?.focus(),
      );
    }
  });
  const selectEffort = usePersistCallback((next: string) =>
    onValueChange({ ...value, effort: next }),
  );
  const selectContextWindow = usePersistCallback((nextWindow: string) => {
    if (contextWindows && nextWindow !== contextWindows.value) {
      contextWindows.onValueChange(nextWindow);
    }
  });

  useEffect(() => {
    if (!open || searching) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.altKey ||
        event.shiftKey ||
        event.repeat ||
        event.isComposing
      ) {
        return;
      }
      const digit = Number(event.key);
      if (!Number.isInteger(digit) || digit < 1 || digit > modelQuickShortcuts.length) {
        return;
      }
      const target = visibleModels[digit - 1];
      if (!target || target.option.disabled) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      selectModel(target.key);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, searching, visibleModels]);

  return (
    <div
      data-slot="composer-model-panel"
      className="baton-conversation-chrome w-fit max-w-full overflow-hidden"
    >
      <div className="grid min-w-0 sm:grid-cols-[46px_minmax(280px,1fr)_168px]">
        <ComposerModelProviderRail
          providers={providers}
          activeProviderId={provider?.id}
          locked={selection.providerLocked}
          onSelectProvider={selectProvider}
        />
        <div className="flex min-h-0 min-w-0 flex-col [&_[data-slot=command-search]]:px-3.25 [&_[data-slot=command-search]]:gap-1.75 [&_[data-slot=command-search]>span:first-child]:size-3.75 [&_[data-slot=command-search]_svg]:size-3.75 [&_[data-slot=command-search]]:h-9.5 [&_[data-slot=command-search]]:pb-0 [&_[cmdk-input]]:text-label [&_[cmdk-list]]:py-1.5 [&_[cmdk-list]]:pl-1.5 [&_[cmdk-list]]:pr-2.5 [&_[cmdk-item]]:h-7.75 [&_[cmdk-item]]:gap-2 [&_[cmdk-item]]:pr-1.5 [&_[data-slot=command-item-end]]:gap-1 [&_[data-slot=command-item-end]]:ps-3 [&_[cmdk-item]>span:first-child>svg]:size-3.75! [&_[cmdk-item]>span:first-child>img]:size-3.75! [&_[data-slot=command-shortcut]]:translate-y-px [&_[cmdk-item]]:text-label [&_[cmdk-group-items]]:gap-0.75 [&_[cmdk-item]_svg]:size-3.5 [&_[data-slot=command-shortcut]]:text-caption [&_[data-slot=command-item-label]]:-translate-y-[1.5px]">
          <Command
            label={t('composerAvailableModels')}
            placeholder={t('composerSearchModelsPlaceholder')}
            emptyText={t('composerNoMatchingModels')}
            options={options}
            selectedValue={activeKey}
            selectionIndicatorPosition="end"
            shortcutVariant="plain"
            density="compact"
            onSelect={selectModel}
            searchValue={search}
            onSearchChange={setSearch}
            shouldFilter
            autoFocus
          />
          {showMore && !searching && (
            <div className="px-2 pb-1.5 [&>button]:translate-y-[1.5px] [&>button]:px-1.5 [&>button]:text-stream-action [&>button]:font-normal [&>button]:text-muted-foreground">
              <Button variant="ghost" size="xs" aria-expanded={expanded} onClick={toggleExpanded}>
                {expanded ? t('composerCollapseModels') : t('composerShowMoreModels')}
              </Button>
            </div>
          )}
        </div>
        <ComposerModelTuning
          effortRef={effortRef}
          model={model}
          effort={effort}
          contextWindows={contextWindows}
          onSelectEffort={selectEffort}
          onSelectContextWindow={selectContextWindow}
        />
      </div>
      <ComposerModelFooter
        serviceTier={selection.serviceTier}
        permissionMode={selection.permissionMode}
        disabled={selection.disabled}
      />
    </div>
  );
});
