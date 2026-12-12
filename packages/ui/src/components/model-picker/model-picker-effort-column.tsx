import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check } from '../../icons';
import { cn } from '../../lib/cn';
import type { SettingsChoiceOption } from './session-settings-bar';

export interface ModelPickerEffortColumnProps {
  readonly reasoningEffort?: string;
  readonly reasoningOptions?: readonly SettingsChoiceOption[];
  readonly serviceTier?: string;
  readonly serviceTierOptions?: readonly SettingsChoiceOption[];
  readonly reasoningLabel?: string;
  readonly serviceTierLabel?: string;
  readonly onChangeReasoningEffort?: (effort: string) => void;
  readonly onChangeServiceTier?: (tier: string) => void;
}

export const ModelPickerEffortColumn = memo(function ModelPickerEffortColumn({
  reasoningEffort,
  reasoningOptions = [],
  serviceTier,
  serviceTierOptions = [],
  reasoningLabel,
  serviceTierLabel,
  onChangeReasoningEffort,
  onChangeServiceTier,
}: ModelPickerEffortColumnProps) {
  const handleEffortClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.effortId;
    if (id !== undefined && onChangeReasoningEffort) {
      onChangeReasoningEffort(id);
    }
  });

  const handleTierClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.tierId;
    if (id !== undefined && onChangeServiceTier) {
      onChangeServiceTier(id);
    }
  });

  if (reasoningOptions.length === 0 && serviceTierOptions.length === 0) {
    return null;
  }

  return (
    <div className="flex w-36 shrink-0 flex-col justify-between border-l border-border/70 p-1.5">
      {reasoningOptions.length > 0 ? (
        <div className="flex flex-col gap-0.5">
          {reasoningLabel ? (
            <div className="px-2 pt-1 pb-1 text-2xs font-medium text-muted-foreground">
              {reasoningLabel}
            </div>
          ) : null}
          {reasoningOptions.map((option) => {
            const active = option.id === reasoningEffort;
            return (
              <button
                key={option.id}
                type="button"
                data-effort-id={option.id}
                onClick={handleEffortClick}
                className={cn(
                  'flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                  active
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span className="truncate">{option.label}</span>
                {active ? <Check className="size-3.5 shrink-0" aria-hidden /> : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {serviceTierOptions.length > 0 ? (
        <div className="mt-2 flex flex-col gap-0.5 border-t border-border/70 pt-2">
          {serviceTierLabel ? (
            <div className="px-2 pb-1 text-2xs font-medium text-muted-foreground">
              {serviceTierLabel}
            </div>
          ) : null}
          {serviceTierOptions.map((option) => {
            const active = option.id === serviceTier;
            return (
              <button
                key={option.id}
                type="button"
                data-tier-id={option.id}
                onClick={handleTierClick}
                className={cn(
                  'flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors',
                  active
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span className="truncate">{option.label}</span>
                {active ? <Check className="size-3.5 shrink-0" aria-hidden /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
});
