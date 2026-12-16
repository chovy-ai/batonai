import { Menu as MenuPrimitive } from '@base-ui/react/menu';
import {
  type FocusEvent,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  useId,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronUp, Lock, ShieldCheck, ShieldOff } from '../../icons';
import { cn } from '../../lib/cn';
import { Menu } from '../menu/menu';
import { MenuPopup } from '../menu/menu-popup';
import { MenuTrigger } from '../menu/menu-trigger';
import { SharedTooltipTrigger } from '../shared-tooltip/shared-tooltip-trigger';
import {
  getPermissionModeDescription,
  getPermissionModeLabel,
  moveHorizontalRadioFocus,
  PERMISSION_MODES,
  type PermissionModePickerLabels,
} from './permission-mode-helpers';
import type { PermissionModeChoice } from './session-settings-bar';

export type { PermissionModePickerLabels };

export interface PermissionModePickerProps {
  readonly value: PermissionModeChoice;
  readonly disabled?: boolean;
  readonly compact?: boolean;
  readonly defaultOpen?: boolean;
  readonly emphasized?: boolean;
  readonly accessDisplay?: 'label' | 'icon';
  readonly align?: 'start' | 'end';
  readonly side?: 'top' | 'bottom';
  readonly disabledModes?: Readonly<Partial<Record<PermissionModeChoice, string>>>;
  readonly labels: PermissionModePickerLabels;
  readonly onChange: (mode: PermissionModeChoice) => void;
}

function renderModeIcon(mode: PermissionModeChoice, className = 'size-3.5 shrink-0') {
  if (mode === 'auto') {
    return <ShieldCheck className={className} aria-hidden />;
  }
  if (mode === 'full_access') {
    return <ShieldOff className={className} aria-hidden />;
  }
  return <Lock className={className} aria-hidden />;
}

export const PermissionModePicker = memo(function PermissionModePicker({
  value,
  disabled = false,
  compact = false,
  defaultOpen = false,
  emphasized = false,
  accessDisplay = 'label',
  align = 'end',
  side = 'top',
  disabledModes,
  labels,
  onChange,
}: PermissionModePickerProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [previewMode, setPreviewMode] = useState<PermissionModeChoice | null>(null);
  const descriptionId = useId();

  const handleOpenChange = usePersistCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setPreviewMode(null);
    }
  });
  const handleValueChange = usePersistCallback((next: unknown) => {
    const mode = next as PermissionModeChoice;
    if (mode && mode !== value && !disabledModes?.[mode]) {
      onChange(mode);
    }
  });
  const handlePreview = usePersistCallback(
    (event: PointerEvent<HTMLElement> | FocusEvent<HTMLElement>) => {
      const mode = event.currentTarget.dataset.permissionMode as PermissionModeChoice | undefined;
      if (mode) {
        setPreviewMode(mode);
      }
    },
  );
  const handleClearPreview = usePersistCallback(() => {
    setPreviewMode(null);
  });
  const handleGroupKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    moveHorizontalRadioFocus(event);
  });

  const currentLabel = getPermissionModeLabel(value, labels);
  const currentDescription = getPermissionModeDescription(value, labels, disabledModes);
  const shownMode = previewMode ?? value;
  const shownLabel = getPermissionModeLabel(shownMode, labels);
  const shownDescription = getPermissionModeDescription(shownMode, labels, disabledModes);
  const tooltipLabel = `${labels.permissionMode}: ${currentLabel}. ${currentDescription}`;

  const triggerButton = (
    <button
      type="button"
      disabled={disabled}
      data-slot="permission-mode-trigger"
      aria-label={`${labels.permissionMode}: ${currentLabel}`}
      className={cn(
        'inline-flex cursor-pointer items-center rounded-lg text-xs font-normal outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:text-foreground disabled:pointer-events-none disabled:opacity-50',
        compact
          ? 'h-7 gap-1.5 px-2 text-muted-foreground hover:bg-foreground/[0.09] data-popup-open:bg-foreground/[0.09]'
          : 'h-6 gap-1 px-1.75 text-foreground/70 hover:bg-accent data-popup-open:bg-accent dark:text-muted-foreground',
        emphasized && 'text-foreground/85',
      )}
    >
      {renderModeIcon(value, compact ? 'size-3.5 shrink-0' : 'size-3 shrink-0')}
      <span className={accessDisplay === 'icon' ? 'sr-only' : 'truncate'}>{currentLabel}</span>
      {compact ? <ChevronUp className="size-3 shrink-0" aria-hidden /> : null}
    </button>
  );

  return (
    <Menu open={open} onOpenChange={handleOpenChange}>
      {compact ? (
        <MenuTrigger render={triggerButton} />
      ) : (
        <SharedTooltipTrigger label={tooltipLabel} side="top">
          <MenuTrigger render={triggerButton} />
        </SharedTooltipTrigger>
      )}
      <MenuPopup align={align} side={side}>
        <div data-slot="composer-permissions-section" className="grid w-72 gap-1.5 px-2 py-1.5">
          <div className="text-xs font-medium text-muted-foreground">{labels.permissionMode}</div>
          <MenuPrimitive.RadioGroup
            aria-label={labels.permissionMode}
            value={value}
            onValueChange={handleValueChange}
            onKeyDown={handleGroupKeyDown}
            className="flex rounded-lg bg-input/40 p-0.5"
          >
            {PERMISSION_MODES.map((mode) => {
              const modeLabel = getPermissionModeLabel(mode, labels);
              return (
                <MenuPrimitive.RadioItem
                  key={mode}
                  value={mode}
                  disabled={Boolean(disabledModes?.[mode])}
                  closeOnClick
                  data-permission-mode={mode}
                  aria-label={modeLabel}
                  aria-describedby={`${descriptionId}-${mode}`}
                  onPointerEnter={handlePreview}
                  onPointerLeave={handleClearPreview}
                  onFocus={handlePreview}
                  onBlur={handleClearPreview}
                  className="flex h-6 flex-1 cursor-pointer items-center justify-center text-muted-foreground outline-none transition-colors first:rounded-l-md last:rounded-r-md data-checked:bg-input/72 data-checked:text-foreground data-disabled:cursor-not-allowed data-disabled:opacity-40 data-highlighted:text-foreground not-data-checked:data-highlighted:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  {renderModeIcon(mode)}
                </MenuPrimitive.RadioItem>
              );
            })}
          </MenuPrimitive.RadioGroup>
          {PERMISSION_MODES.map((mode) => (
            <span key={mode} id={`${descriptionId}-${mode}`} className="sr-only">
              {getPermissionModeDescription(mode, labels, disabledModes)}
            </span>
          ))}
          <div className="grid gap-0.5" aria-hidden="true">
            <span
              className={cn(
                'text-sm',
                shownMode === value ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {shownLabel}
            </span>
            <span className="min-h-8 text-xs leading-4 text-muted-foreground">
              {shownDescription}
            </span>
          </div>
        </div>
      </MenuPopup>
    </Menu>
  );
});
