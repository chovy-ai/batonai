import { type ChangeEvent, type MouseEvent, memo, useMemo, useState } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import {
  AntigravityLogo,
  Check,
  ChevronsUpDown,
  ClaudeLogo,
  OpenAIBlossom,
  Search,
} from '../../icons';
import { cn } from '../../lib/cn';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { Popover } from '../popover/popover';
import { PopoverPopup } from '../popover/popover-popup';
import { PopoverTrigger } from '../popover/popover-trigger';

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
}

export interface ModelPickerProps {
  readonly provider: ModelProviderId;
  readonly modelId: string;
  readonly providers: readonly ModelProviderOption[];
  readonly models: readonly ModelChoiceOption[];
  readonly disabled?: boolean;
  readonly labels: ModelPickerLabels;
  readonly onSelectProvider: (provider: ModelProviderId) => void;
  readonly onSelectModel: (modelId: string) => void;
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

export const ModelPicker = memo(function ModelPicker({
  provider,
  modelId,
  providers,
  models,
  disabled = false,
  labels,
  onSelectProvider,
  onSelectModel,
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

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button variant="ghost" size="xs" disabled={disabled} className="max-w-52 gap-1.5">
            {renderProviderIcon(provider)}
            <span className="truncate">
              {currentModel?.name ?? (modelId || labels.selectModel)}
            </span>
            <ChevronsUpDown className="size-3 shrink-0 opacity-60" aria-hidden />
          </Button>
        }
      />
      <PopoverPopup align="start" className="w-80 p-2">
        <div className="mb-2 flex items-center gap-1 rounded-lg bg-muted/60 p-1">
          {providers.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!item.available}
              data-provider={item.id}
              onClick={handleProviderClick}
              className={cn(
                'flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1 text-2xs font-medium transition-colors',
                provider === item.id
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground',
                !item.available && 'opacity-40',
              )}
            >
              {renderProviderIcon(item.id)}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>

        <div className="relative mb-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            size="sm"
            value={query}
            onChange={handleSearchChange}
            placeholder={labels.searchPlaceholder}
            className="w-full pl-7"
          />
        </div>

        <div role="listbox" className="flex max-h-60 flex-col gap-0.5 overflow-y-auto">
          {filteredModels.length === 0 ? (
            <div className="px-2 py-4 text-center text-xs text-muted-foreground">
              {labels.noModels}
            </div>
          ) : (
            filteredModels.map((item) => {
              const selected = item.id === modelId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-model-id={item.id}
                  onClick={handleModelClick}
                  className={cn(
                    'flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                    selected ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{item.name}</div>
                    {item.description ? (
                      <div className="truncate text-2xs text-muted-foreground">
                        {item.description}
                      </div>
                    ) : null}
                  </div>
                  {selected ? <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden /> : null}
                </button>
              );
            })
          )}
        </div>
      </PopoverPopup>
    </Popover>
  );
});
