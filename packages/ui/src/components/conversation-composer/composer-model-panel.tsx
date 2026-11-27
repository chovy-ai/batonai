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
      provider?.models.map((option) => ({
        key: JSON.stringify([provider.id, option.id]),
        option,
      })) ?? [],
    [provider],
  );
  const searching = search.trim().length > 0;
  const showMore = providerModels.some(
    ({ key, option }) => option.hiddenByDefault && key !== activeKey,
  );
  const visibleModels = useMemo(
    () =>
      providerModels.filter(
        ({ key, option }) => expanded || searching || !option.hiddenByDefault || key === activeKey,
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
    <div className="@container w-(--baton-width-model-panel) max-w-(--radix-popover-content-available-width)">
      <div className="grid min-w-0 @md:grid-cols-[2.5rem_minmax(0,1fr)_10rem]">
        <ComposerModelProviderRail
          providers={providers}
          activeProviderId={provider?.id}
          locked={selection.providerLocked}
          onSelectProvider={selectProvider}
        />
        <div className="min-w-0">
          <Command
            label={t('composerAvailableModels')}
            placeholder={t('composerSearchModelsPlaceholder')}
            emptyText={t('composerNoMatchingModels')}
            options={options}
            selectedValue={activeKey}
            selectionIndicatorPosition="inline"
            shortcutVariant="plain"
            density="compact"
            onSelect={selectModel}
            searchValue={search}
            onSearchChange={setSearch}
            shouldFilter
            autoFocus
          />
          {showMore && !searching && (
            <div className="px-2 pb-1.5 [&>button]:-translate-y-[1.5px] [&>button]:px-1.25 [&>button]:text-compact-label [&>button]:font-normal [&>button]:text-muted-foreground">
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
