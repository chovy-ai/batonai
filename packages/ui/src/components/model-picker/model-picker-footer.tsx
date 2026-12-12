import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import { resolveServiceTierSpeed } from './effort-glyph-helpers';
import { FastBolt } from './fast-bolt';
import { PermissionModePicker, type PermissionModePickerLabels } from './permission-mode-picker';
import type { PermissionModeChoice } from './session-settings-bar';

export interface ServiceTierChoiceOption {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
}

export interface ModelPickerFooterProps {
  readonly serviceTier?: string;
  readonly serviceTierOptions?: readonly ServiceTierChoiceOption[];
  readonly serviceTierLabel?: string;
  readonly onChangeServiceTier?: (tier: string) => void;
  readonly permissionMode?: PermissionModeChoice;
  readonly permissionLabels?: PermissionModePickerLabels;
  readonly onChangePermissionMode?: (mode: PermissionModeChoice) => void;
}

const EMPTY_TIERS: readonly ServiceTierChoiceOption[] = [];

export const ModelPickerFooter = memo(function ModelPickerFooter({
  serviceTier,
  serviceTierOptions = EMPTY_TIERS,
  serviceTierLabel = 'Speed',
  onChangeServiceTier,
  permissionMode,
  permissionLabels,
  onChangePermissionMode,
}: ModelPickerFooterProps) {
  const handleTierClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const id = event.currentTarget.dataset.tierId;
    if (id !== undefined && onChangeServiceTier) {
      onChangeServiceTier(id);
    }
  });

  const hasTiers = serviceTierOptions.length > 0 && Boolean(onChangeServiceTier);
  const hasPermissions = Boolean(permissionMode && permissionLabels && onChangePermissionMode);

  if (!hasTiers && !hasPermissions) {
    return null;
  }

  return (
    <div
      data-slot="model-picker-footer"
      className="flex flex-wrap items-center gap-2 border-t border-border/70 bg-muted/40 px-3 py-2"
    >
      {hasTiers ? (
        <fieldset
          aria-label={serviceTierLabel}
          className="m-0 flex rounded-lg border-0 bg-input/40 p-0.5"
        >
          {serviceTierOptions.map((option) => {
            const active = option.id === serviceTier;
            const speed = resolveServiceTierSpeed(option.id);
            const button = (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                data-checked={active || undefined}
                data-tier-id={option.id}
                onClick={handleTierClick}
                className="flex h-6 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-xs text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-checked:bg-input/75 data-checked:text-foreground"
              >
                {speed.fast ? <FastBolt ultra={speed.ultra} /> : null}
                <span>{option.label}</span>
              </button>
            );

            if (!option.description) {
              return button;
            }

            return (
              <SharedTooltipTrigger key={option.id} label={option.description} side="top">
                {button}
              </SharedTooltipTrigger>
            );
          })}
        </fieldset>
      ) : null}

      {hasPermissions && permissionMode && permissionLabels && onChangePermissionMode ? (
        <div className="ms-auto">
          <PermissionModePicker
            compact
            value={permissionMode}
            labels={permissionLabels}
            onChange={onChangePermissionMode}
          />
        </div>
      ) : null}
    </div>
  );
});
