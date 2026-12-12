import {
  type FocusEvent,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  useId,
  useState,
} from 'react';
import { usePersistCallback } from '../../hooks/use-persist-callback';
import { ChevronUp, Shield, ShieldAlert, Sparkles } from '../../icons';
import { cn } from '../../lib/cn';
import { Menu } from '../menu/menu';
import { MenuPopup } from '../menu/menu-popup';
import { MenuRadioGroup } from '../menu/menu-radio-group';
import { MenuRadioItem } from '../menu/menu-radio-item';
import { MenuTrigger } from '../menu/menu-trigger';
import {
  getPermissionModeDescription,
  getPermissionModeLabel,
  PERMISSION_MODES,
} from './permission-mode-helpers';
import type { PermissionModeChoice } from './session-settings-bar';

export interface PermissionModePickerLabels {
  readonly permissionMode: string;
  readonly permissionDefault: string;
  readonly permissionAuto: string;
  readonly permissionFullAccess: string;
  readonly permissionDefaultDesc?: string;
  readonly permissionAutoDesc?: string;
  readonly permissionFullAccessDesc?: string;
}

export interface PermissionModePickerProps {
  readonly value: PermissionModeChoice;
  readonly disabled?: boolean;
  readonly compact?: boolean;
  readonly labels: PermissionModePickerLabels;
  readonly onChange: (mode: PermissionModeChoice) => void;
}

function renderModeIcon(mode: PermissionModeChoice) {
  if (mode === 'auto') {
    return <Sparkles className="size-3.5 shrink-0" aria-hidden />;
  }
  if (mode === 'full_access') {
    return <ShieldAlert className="size-3.5 shrink-0" aria-hidden />;
  }
  return <Shield className="size-3.5 shrink-0" aria-hidden />;
}

export const PermissionModePicker = memo(function PermissionModePicker({
  value,
  disabled = false,
  compact = false,
  labels,
  onChange,
}: PermissionModePickerProps) {
  const [previewMode, setPreviewMode] = useState<PermissionModeChoice | null>(null);
  const descriptionId = useId();

  const handleValueChange = usePersistCallback((next: unknown) => {
    const mode = next as PermissionModeChoice;
    if (mode && mode !== value) {
      onChange(mode);
    }
  });

  const handleSegmentEnter = usePersistCallback((event: PointerEvent<HTMLElement>) => {
    const mode = event.currentTarget.dataset.permissionMode as PermissionModeChoice | undefined;
    if (mode) {
      setPreviewMode(mode);
    }
  });

  const handleSegmentFocus = usePersistCallback((event: FocusEvent<HTMLElement>) => {
    const mode = event.currentTarget.dataset.permissionMode as PermissionModeChoice | undefined;
    if (mode) {
      setPreviewMode(mode);
    }
  });

  const handleClearPreview = usePersistCallback(() => {
    setPreviewMode(null);
  });

  const handleGroupKeyDown = usePersistCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') {
      return;
    }
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitemradio"]'),
    );
    const index = items.indexOf(document.activeElement as HTMLElement);
    const next = items[index + (event.key === 'ArrowRight' ? 1 : -1)];
    if (index < 0 || !next) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    next.focus();
  });

  const shownMode = previewMode ?? value;
  const shownLabel = getPermissionModeLabel(shownMode, labels);
  const shownDescription = getPermissionModeDescription(shownMode, labels);

  return (
    <Menu>
      <MenuTrigger
        render={
          <button
            type="button"
            disabled={disabled}
            data-slot="permission-mode-trigger"
            aria-label={`${labels.permissionMode}: ${getPermissionModeLabel(value, labels)}`}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-md text-xs text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-accent data-popup-open:text-foreground disabled:pointer-events-none disabled:opacity-50',
              compact ? 'h-7 px-2' : 'h-6 px-1.5',
            )}
          >
            {renderModeIcon(value)}
            <span className="truncate">{getPermissionModeLabel(value, labels)}</span>
            {compact ? <ChevronUp className="size-3 shrink-0 opacity-60" aria-hidden /> : null}
          </button>
        }
      />
      <MenuPopup align="end" side="top">
        <div data-slot="composer-permissions-section" className="grid w-72 gap-1.5 px-2 py-1.5">
          <div className="text-xs font-medium text-muted-foreground">{labels.permissionMode}</div>
          <MenuRadioGroup
            aria-label={labels.permissionMode}
            value={value}
            onValueChange={handleValueChange}
            onKeyDown={handleGroupKeyDown}
            className="flex rounded-lg bg-input/40 p-0.5"
          >
            {PERMISSION_MODES.map((mode) => {
              const modeLabel = getPermissionModeLabel(mode, labels);
              return (
                <MenuRadioItem
                  key={mode}
                  value={mode}
                  data-permission-mode={mode}
                  aria-label={modeLabel}
                  aria-describedby={`${descriptionId}-${mode}`}
                  onPointerEnter={handleSegmentEnter}
                  onPointerLeave={handleClearPreview}
                  onFocus={handleSegmentFocus}
                  onBlur={handleClearPreview}
                  className="flex h-7 flex-1 cursor-pointer items-center justify-center rounded-md px-0 text-muted-foreground outline-none data-checked:bg-input/75 data-checked:text-foreground data-highlighted:text-foreground [&>[data-slot=menu-radio-item-indicator]]:hidden"
                >
                  {renderModeIcon(mode)}
                </MenuRadioItem>
              );
            })}
          </MenuRadioGroup>

          {PERMISSION_MODES.map((mode) => (
            <span key={mode} id={`${descriptionId}-${mode}`} className="sr-only">
              {getPermissionModeDescription(mode, labels)}
            </span>
          ))}

          <div className="grid gap-0.5" aria-hidden="true">
            <span
              className={cn(
                'text-sm font-medium',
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
