import { memo, useMemo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Check, Gauge, Zap } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuPopup } from '../menu/menu-popup';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuTrigger } from '../menu/menu-trigger';
import { EffortGlyph } from './effort-glyph';
import {
  formatEffortLabel,
  resolveEffortGlyph,
  resolveServiceTierSpeed,
} from './effort-glyph-helpers';
import { FastBolt } from './fast-bolt';
import { PermissionModePicker } from './permission-mode-picker';

export type PermissionModeChoice = 'default' | 'auto' | 'full_access';

export interface SettingsChoiceOption {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly isDefault?: boolean;
}

export interface SessionSettingsBarLabels {
  readonly reasoningEffort: string;
  readonly serviceTier: string;
  readonly permissionMode: string;
  readonly permissionDefault: string;
  readonly permissionAuto: string;
  readonly permissionFullAccess: string;
  readonly permissionDefaultDesc?: string;
  readonly permissionAutoDesc?: string;
  readonly permissionFullAccessDesc?: string;
}

export interface SessionSettingsBarProps {
  readonly reasoningEffort: string;
  readonly reasoningOptions: readonly SettingsChoiceOption[];
  readonly serviceTier: string;
  readonly serviceTierOptions: readonly SettingsChoiceOption[];
  readonly permissionMode: PermissionModeChoice;
  readonly labels: SessionSettingsBarLabels;
  readonly onChangeReasoningEffort: (effort: string) => void;
  readonly onChangeServiceTier: (tier: string) => void;
  readonly onChangePermissionMode: (mode: PermissionModeChoice) => void;
}

export const SessionSettingsBar = memo(function SessionSettingsBar({
  reasoningEffort,
  reasoningOptions,
  serviceTier,
  serviceTierOptions,
  permissionMode,
  labels,
  onChangeReasoningEffort,
  onChangeServiceTier,
  onChangePermissionMode,
}: SessionSettingsBarProps) {
  const handleEffortChange = usePersistCallback((value: unknown) => {
    if (typeof value === 'string' && value !== reasoningEffort) {
      onChangeReasoningEffort(value);
    }
  });
  const handleTierChange = usePersistCallback((value: unknown) => {
    if (typeof value === 'string' && value !== serviceTier) {
      onChangeServiceTier(value);
    }
  });

  const effortGlyph = useMemo(
    () => resolveEffortGlyph(reasoningOptions, reasoningEffort),
    [reasoningEffort, reasoningOptions],
  );
  const tierSpeed = resolveServiceTierSpeed(serviceTier);
  const currentEffortText =
    effortGlyph?.label ??
    (reasoningEffort ? formatEffortLabel(reasoningEffort) : reasoningOptions[0]?.label || '');
  const currentTierText =
    serviceTierOptions.find((item) => item.id === serviceTier)?.label ??
    serviceTierOptions[0]?.label ??
    '';

  return (
    <div data-slot="session-settings-bar" className="flex items-center gap-1">
      {reasoningOptions.length > 0 ? (
        <Menu>
          <MenuTrigger
            render={
              <Button
                variant="ghost"
                size="xs"
                aria-label={
                  currentEffortText
                    ? `${labels.reasoningEffort}: ${currentEffortText}`
                    : labels.reasoningEffort
                }
                className="h-6 gap-1.5 rounded-md px-1.5 font-normal text-muted-foreground hover:text-foreground"
              >
                {effortGlyph && !effortGlyph.special ? (
                  <EffortGlyph count={effortGlyph.count} filled={effortGlyph.filled} size="xs" />
                ) : (
                  <Gauge className="size-3 shrink-0" aria-hidden />
                )}
                <span>{currentEffortText}</span>
              </Button>
            }
          />
          <MenuPopup align="start" side="top">
            <div className="px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
              {labels.reasoningEffort}
            </div>
            <MenuRadioGroup value={reasoningEffort} onValueChange={handleEffortChange}>
              {reasoningOptions.map((option) => (
                <MenuRadioItem key={option.id} value={option.id} closeOnClick>
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className="truncate">
                      {option.label.toLowerCase() === option.id.toLowerCase()
                        ? formatEffortLabel(option.id)
                        : option.label}
                    </span>
                    {option.id === reasoningEffort ? (
                      <Check className="size-3.5 shrink-0" aria-hidden />
                    ) : null}
                  </span>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuPopup>
        </Menu>
      ) : null}

      {serviceTierOptions.length > 0 ? (
        <Menu>
          <MenuTrigger
            render={
              <Button
                variant="ghost"
                size="xs"
                aria-label={
                  currentTierText ? `${labels.serviceTier}: ${currentTierText}` : labels.serviceTier
                }
                className="h-6 gap-1.5 rounded-md px-1.5 font-normal text-muted-foreground hover:text-foreground"
              >
                {tierSpeed.fast ? (
                  <FastBolt ultra={tierSpeed.ultra} />
                ) : (
                  <Zap className="size-3 shrink-0" aria-hidden />
                )}
                <span>{currentTierText}</span>
              </Button>
            }
          />
          <MenuPopup align="start" side="top">
            <div className="px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
              {labels.serviceTier}
            </div>
            <MenuRadioGroup value={serviceTier} onValueChange={handleTierChange}>
              {serviceTierOptions.map((option) => (
                <MenuRadioItem key={option.id} value={option.id} closeOnClick>
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      {resolveServiceTierSpeed(option.id).fast ? (
                        <FastBolt ultra={resolveServiceTierSpeed(option.id).ultra} />
                      ) : null}
                      <span>{option.label}</span>
                    </span>
                    {option.id === serviceTier ? (
                      <Check className="size-3.5 shrink-0" aria-hidden />
                    ) : null}
                  </span>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuPopup>
        </Menu>
      ) : null}

      <PermissionModePicker
        value={permissionMode}
        labels={labels}
        align="start"
        onChange={onChangePermissionMode}
      />
    </div>
  );
});
