import { type ChangeEvent, type MouseEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { AntigravityLogo, ChevronDown, ClaudeLogo, OpenAIBlossom } from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';
import { ModelPickerEffortColumn } from './model-picker-effort-column';
import { ModelPickerList } from './model-picker-list';
import type { SettingsChoiceOption } from './session-settings-bar';

export type ModelProviderId = 'claude' | 'codex' | 'antigravity';

export interface ModelProviderOption {
  readonly id: ModelProviderId;
  readonly label: string;
  readonly available: boolean;
}

export interface ModelChoiceOption {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
}

export interface ModelPickerLabels {
  readonly searchPlaceholder: string;
  readonly noModels: string;
  readonly selectModel: string;
  readonly reasoningEffort?: string;
  readonly serviceTier?: string;
}

export interface ModelPickerProps {
  readonly provider: ModelProviderId;
  readonly modelId: string;
  readonly providers: readonly ModelProviderOption[];
  readonly models: readonly ModelChoiceOption[];
  readonly reasoningEffort?: string;
  readonly reasoningOptions?: readonly SettingsChoiceOption[];
  readonly serviceTier?: string;
  readonly serviceTierOptions?: readonly SettingsChoiceOption[];
  readonly disabled?: boolean;
  readonly labels: ModelPickerLabels;
  readonly onSelectProvider: (provider: ModelProviderId) => void;
  readonly onSelectModel: (modelId: string) => void;
  readonly onChangeReasoningEffort?: (effort: string) => void;
  readonly onChangeServiceTier?: (tier: string) => void;
}

function renderProviderIcon(provider: ModelProviderId) {
  if (provider === 'claude') {
    return <ClaudeLogo size={14} aria-hidden />;
  }
  if (provider === 'codex') {
    return <OpenAIBlossom size={14} aria-hidden />;
  }
  return <AntigravityLogo size={14} aria-hidden />;
}

const EMPTY_OPTIONS: readonly SettingsChoiceOption[] = [];

export const ModelPicker = memo(function ModelPicker({
  provider,
  modelId,
  providers,
  models,
  reasoningEffort,
  reasoningOptions = EMPTY_OPTIONS,
  serviceTier,
  serviceTierOptions = EMPTY_OPTIONS,
  disabled = false,
  labels,
  onSelectProvider,
  onSelectModel,
  onChangeReasoningEffort,
  onChangeServiceTier,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const handleSearchChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
  });

  const handleProviderClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.provider as ModelProviderId | undefined;
    if (next) {
      onSelectProvider(next);
    }
  });

  const handleModelClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.modelId;
    if (next) {
      onSelectModel(next);
      setOpen(false);
    }
  });

  const filteredModels = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return models;
    }
    return models.filter(
      (item) =>
        item.name.toLowerCase().includes(normalized) ||
        item.id.toLowerCase().includes(normalized) ||
        (item.description ?? '').toLowerCase().includes(normalized),
    );
  }, [models, query]);

  const currentModel = models.find((item) => item.id === modelId);
  const effortBadge = reasoningOptions.find((item) => item.id === reasoningEffort)?.label;
  const hasEffortColumn = reasoningOptions.length > 0 || serviceTierOptions.length > 0;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            className="h-8 max-w-72 gap-1.5 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {renderProviderIcon(provider)}
            <span className="truncate text-foreground">
              {currentModel?.name ?? (modelId || labels.selectModel)}
            </span>
            {effortBadge ? (
              <span className="shrink-0 text-2xs font-normal text-muted-foreground">
                {effortBadge}
              </span>
            ) : null}
            <ChevronDown className="size-3 shrink-0 opacity-60" aria-hidden />
          </Button>
        }
      />
      <PopoverPopup
        align="end"
        side="top"
        className={cn(
          'p-0',
          hasEffortColumn ? 'w-[min(34rem,calc(100vw-2rem))]' : 'w-[min(24rem,calc(100vw-2rem))]',
        )}
      >
        <div className="flex min-h-56">
          <div className="flex w-28 shrink-0 flex-col gap-0.5 border-r border-border/70 p-1.5">
            {providers.map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={!item.available}
                data-provider={item.id}
                onClick={handleProviderClick}
                className={cn(
                  'flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                  provider === item.id
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  !item.available && 'opacity-40',
                )}
              >
                {renderProviderIcon(item.id)}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </div>

          <ModelPickerList
            query={query}
            modelId={modelId}
            models={filteredModels}
            searchPlaceholder={labels.searchPlaceholder}
            noModels={labels.noModels}
            onSearchChange={handleSearchChange}
            onModelClick={handleModelClick}
          />

          <ModelPickerEffortColumn
            reasoningEffort={reasoningEffort}
            reasoningOptions={reasoningOptions}
            serviceTier={serviceTier}
            serviceTierOptions={serviceTierOptions}
            reasoningLabel={labels.reasoningEffort}
            serviceTierLabel={labels.serviceTier}
            onChangeReasoningEffort={onChangeReasoningEffort}
            onChangeServiceTier={onChangeServiceTier}
          />
        </div>
      </PopoverPopup>
    </Popover>
  );
});
