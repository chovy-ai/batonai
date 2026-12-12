import { type MouseEvent, memo } from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { Brain, Shield, Zap } from '../../icons';
import { Button } from '../button/button';
import { Menu } from '../menu/menu';
import { MenuItem } from '../menu/menu-item';
import { MenuPopup } from '../menu/menu-popup';
import { MenuTrigger } from '../menu/menu-trigger';

export type PermissionModeChoice = 'default' | 'auto' | 'full_access';

export interface SettingsChoiceOption {
  readonly id: string;
  readonly label: string;
}

export interface SessionSettingsBarLabels {
  readonly reasoningEffort: string;
  readonly serviceTier: string;
  readonly permissionMode: string;
  readonly permissionDefault: string;
  readonly permissionAuto: string;
  readonly permissionFullAccess: string;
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

const PERMISSION_MODES: readonly PermissionModeChoice[] = ['default', 'auto', 'full_access'];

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
  const handleEffortClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const id = event.currentTarget.dataset.effortId;
    if (id !== undefined) {
      onChangeReasoningEffort(id);
    }
  });

  const handleTierClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const id = event.currentTarget.dataset.tierId;
    if (id !== undefined) {
      onChangeServiceTier(id);
    }
  });

  const handlePermissionClick = usePersistCallback((event: MouseEvent<HTMLElement>) => {
    const mode = event.currentTarget.dataset.permissionMode as PermissionModeChoice | undefined;
    if (mode) {
      onChangePermissionMode(mode);
    }
  });

  const permissionLabel = (mode: PermissionModeChoice) => {
    if (mode === 'auto') {
      return labels.permissionAuto;
    }
    if (mode === 'full_access') {
      return labels.permissionFullAccess;
    }
    return labels.permissionDefault;
  };

  const currentEffortText = reasoningEffort || reasoningOptions[0]?.label || '';
  const currentTierText =
    serviceTierOptions.find((item) => item.id === serviceTier)?.label ??
    serviceTierOptions[0]?.label ??
    '';
  const currentPermissionText = permissionLabel(permissionMode);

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
                className="gap-1"
              >
                <Brain className="size-3.5 text-muted-foreground" aria-hidden />
                <span>{currentEffortText}</span>
              </Button>
            }
          />
          <MenuPopup align="start">
            {reasoningOptions.map((option) => (
              <MenuItem key={option.id} data-effort-id={option.id} onClick={handleEffortClick}>
                {option.label}
              </MenuItem>
            ))}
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
                className="gap-1"
              >
                <Zap className="size-3.5 text-muted-foreground" aria-hidden />
                <span>{currentTierText}</span>
              </Button>
            }
          />
          <MenuPopup align="start">
            {serviceTierOptions.map((option) => (
              <MenuItem key={option.id} data-tier-id={option.id} onClick={handleTierClick}>
                {option.label}
              </MenuItem>
            ))}
          </MenuPopup>
        </Menu>
      ) : null}

      <Menu>
        <MenuTrigger
          render={
            <Button
              variant="ghost"
              size="xs"
              aria-label={`${labels.permissionMode}: ${currentPermissionText}`}
              className="gap-1"
            >
              <Shield className="size-3.5 text-muted-foreground" aria-hidden />
              <span>{currentPermissionText}</span>
            </Button>
          }
        />
        <MenuPopup align="start">
          {PERMISSION_MODES.map((mode) => (
            <MenuItem key={mode} data-permission-mode={mode} onClick={handlePermissionClick}>
              {permissionLabel(mode)}
            </MenuItem>
          ))}
        </MenuPopup>
      </Menu>
    </div>
  );
});
