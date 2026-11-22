import { type MouseEvent, memo, useMemo, useRef, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Button } from '../button/button';
import { ChoiceList } from '../choice-list/choice-list';
import { Command } from '../command/command';
import { Tooltip } from '../tooltip/tooltip';
import { TooltipProvider } from '../tooltip/tooltip-provider';
import type { ComposerModelOption, ComposerModelSelection } from './conversation-composer-types';

export const ComposerModelPanel = memo(function ComposerModelPanel({
  selection,
  model,
  effort,
}: {
  selection: ComposerModelSelection;
  model?: ComposerModelOption;
  effort?: string;
}) {
  const { providers, value, onValueChange, onBrowseProvider } = selection;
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
  const options = useMemo(
    () =>
      providerModels
        .filter(
          ({ key, option }) =>
            expanded || searching || !option.hiddenByDefault || key === activeKey,
        )
        .map(({ key, option }) => ({
          value: key,
          label: option.label,
          icon: provider?.icon,
          keywords: provider ? [provider.label] : undefined,
          disabled: option.disabled,
        })),
    [activeKey, expanded, provider, providerModels, searching],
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
  const selectEffort = usePersistCallback((nextEffort: string) => {
    onValueChange({ ...value, effort: nextEffort });
  });
  const levels = useMemo(
    () =>
      model?.efforts?.map((level) => ({
        ...level,
        label: level.value === model.defaultEffort ? `${level.label}（默认）` : level.label,
      })) ?? [],
    [model],
  );

  return (
    <div className="@container w-128 max-w-(--radix-popover-content-available-width)">
      <div className="grid min-w-0 @md:grid-cols-[auto_minmax(0,1fr)_10rem]">
        <fieldset className="baton-scrollbar max-h-72 min-w-0 overflow-auto border-b border-border p-1 @md:border-r @md:border-b-0">
          <legend className="sr-only">模型来源</legend>
          <div className="flex gap-1 @md:flex-col">
            <TooltipProvider>
              {providers.map(({ id, label, icon }) => (
                <Tooltip key={id} content={label} side="right">
                  <Button
                    aria-label={label}
                    aria-pressed={provider?.id === id}
                    size={icon ? 'icon-sm' : 'xs'}
                    variant={provider?.id === id ? 'selected' : 'ghost'}
                    data-provider-id={id}
                    onClick={selectProvider}
                  >
                    {icon ? (
                      <span aria-hidden="true" className="flex">
                        {icon}
                      </span>
                    ) : (
                      label
                    )}
                  </Button>
                </Tooltip>
              ))}
            </TooltipProvider>
          </div>
        </fieldset>
        <div className="min-w-0">
          <Command
            label="可用模型"
            placeholder="搜索模型…"
            emptyText="没有匹配的模型"
            options={options}
            selectedValue={activeKey}
            selectionIndicatorPosition="end"
            onSelect={selectModel}
            searchValue={search}
            onSearchChange={setSearch}
            shouldFilter
            autoFocus
          />
          {showMore && !searching && (
            <div className="px-2 pb-1">
              <Button variant="ghost" size="xs" aria-expanded={expanded} onClick={toggleExpanded}>
                {expanded ? '收起模型' : '显示更多模型'}
              </Button>
            </div>
          )}
        </div>
        <div
          ref={effortRef}
          className="min-w-0 border-t border-border p-1 pt-3 @md:border-t-0 @md:border-l"
        >
          {levels.length > 0 ? (
            <ChoiceList
              label="推理强度"
              options={levels}
              value={effort ?? ''}
              onValueChange={selectEffort}
            />
          ) : (
            <p className="px-2 text-caption text-muted-foreground">此模型没有可调的推理强度</p>
          )}
        </div>
      </div>
    </div>
  );
});
