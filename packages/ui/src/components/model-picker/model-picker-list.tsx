import { type ChangeEvent, type MouseEvent, memo } from 'react';
import { Check, Search } from '../../icons';
import { cn } from '../../lib/cn';
import { Input } from '../input/input';
import type { ModelChoiceOption } from './model-picker';

export interface ModelPickerListProps {
  readonly query: string;
  readonly modelId: string;
  readonly models: readonly ModelChoiceOption[];
  readonly searchPlaceholder: string;
  readonly noModels: string;
  readonly onSearchChange: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onModelClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

export const ModelPickerList = memo(function ModelPickerList({
  query,
  modelId,
  models,
  searchPlaceholder,
  noModels,
  onSearchChange,
  onModelClick,
}: ModelPickerListProps) {
  return (
    <div className="flex min-w-0 flex-1 flex-col p-1.5">
      <div className="relative mb-1.5">
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          size="sm"
          value={query}
          onChange={onSearchChange}
          placeholder={searchPlaceholder}
          className="w-full pl-7"
        />
      </div>

      <div role="listbox" className="flex max-h-60 flex-1 flex-col gap-0.5 overflow-y-auto">
        {models.length === 0 ? (
          <div className="px-2 py-6 text-center text-xs text-muted-foreground">{noModels}</div>
        ) : (
          models.map((item) => {
            const selected = item.id === modelId;
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={selected}
                data-model-id={item.id}
                onClick={onModelClick}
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
    </div>
  );
});
