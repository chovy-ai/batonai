import { Radio as RadioPrimitive } from '@base-ui/react/radio';
import { RadioGroup as RadioGroupPrimitive } from '@base-ui/react/radio-group';
import { memo } from 'react';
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
  readonly disabledPermissionModes?: Readonly<Partial<Record<PermissionModeChoice, string>>>;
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
  disabledPermissionModes,
  onChangePermissionMode,
}: ModelPickerFooterProps) {
  const handleTierChange = usePersistCallback((next: unknown) => {
    if (typeof next === 'string' && onChangeServiceTier) {
      onChangeServiceTier(next);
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
        <RadioGroupPrimitive
          aria-label={serviceTierLabel}
          value={serviceTier ?? ''}
          onValueChange={handleTierChange}
          className="flex rounded-lg bg-input/40 p-0.5"
        >
          {serviceTierOptions.map((option) => {
            const speed = resolveServiceTierSpeed(option.id);
            const segment = (
              <RadioPrimitive.Root
                key={option.id}
                value={option.id}
                data-tier-id={option.id}
                className="flex h-6 cursor-pointer items-center justify-center gap-1 px-2 text-xs text-muted-foreground outline-none transition-colors first:rounded-l-md last:rounded-r-md hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-checked:bg-input/72 data-checked:text-foreground"
              >
                {speed.fast ? <FastBolt ultra={speed.ultra} /> : null}
                <span>{option.label}</span>
              </RadioPrimitive.Root>
            );

            if (!option.description) {
              return segment;
            }

            return (
              <SharedTooltipTrigger key={option.id} label={option.description} side="top">
                {segment}
              </SharedTooltipTrigger>
            );
          })}
        </RadioGroupPrimitive>
      ) : null}

      {hasPermissions && permissionMode && permissionLabels && onChangePermissionMode ? (
        <div className="ms-auto">
          <PermissionModePicker
            compact
            value={permissionMode}
            labels={permissionLabels}
            disabledModes={disabledPermissionModes}
            onChange={onChangePermissionMode}
          />
        </div>
      ) : null}
    </div>
  );
});
