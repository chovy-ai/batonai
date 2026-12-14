import { memo } from 'react';
import { Monitor, Moon, Sun } from '../../icons';
import { cn } from '../../lib/cn';
import type { ThemeMode } from '../../theme/theme';

export interface SettingsThemeOption {
  readonly mode: ThemeMode;
  readonly label: string;
  readonly description: string;
}

export interface SettingsThemeCardsProps {
  readonly value: ThemeMode;
  readonly options: readonly SettingsThemeOption[];
  readonly groupLabel: string;
  readonly onChange: (mode: ThemeMode) => void;
}

function renderModeIcon(mode: ThemeMode) {
  switch (mode) {
    case 'light':
      return <Sun className="size-4" aria-hidden />;
    case 'dark':
      return <Moon className="size-4" aria-hidden />;
    case 'system':
      return <Monitor className="size-4" aria-hidden />;
  }
}

export const SettingsThemeCards = memo(function SettingsThemeCards({
  value,
  options,
  groupLabel,
  onChange,
}: SettingsThemeCardsProps) {
  return (
    <fieldset
      aria-label={groupLabel}
      data-slot="settings-theme-cards"
      className="grid grid-cols-1 gap-3 border-0 p-0 sm:grid-cols-3"
    >
      {options.map((option) => {
        const selected = option.mode === value;
        return (
          <button
            key={option.mode}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.mode)}
            className={cn(
              'group flex flex-col gap-2.5 rounded-xl border p-3 text-start transition-colors',
              selected
                ? 'border-primary bg-card shadow-xs ring-1 ring-primary/30'
                : 'border-border/70 bg-card/40 hover:border-border hover:bg-card/80',
            )}
          >
            <div
              aria-hidden
              data-theme={option.mode === 'system' ? undefined : option.mode}
              className="flex h-16 w-full overflow-hidden rounded-lg border border-border bg-background"
            >
              <div className="flex w-1/3 flex-col gap-1.5 border-e border-sidebar-border bg-sidebar p-2">
                <span className="h-1.5 w-8 rounded-full bg-sidebar-muted-foreground/35" />
                <span className="h-1.5 w-6 rounded-full bg-sidebar-muted-foreground/20" />
                <span className="h-1.5 w-7 rounded-full bg-sidebar-muted-foreground/20" />
              </div>
              <div className="flex flex-1 flex-col justify-between p-2">
                <div className="space-y-1">
                  <span className="block h-1.5 w-3/4 rounded-full bg-foreground/25" />
                  <span className="block h-1.5 w-1/2 rounded-full bg-muted-foreground/25" />
                </div>
                <div className="flex justify-end">
                  <span className="h-2.5 w-8 rounded-sm bg-primary/80" />
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground group-hover:text-foreground">
                {renderModeIcon(option.mode)}
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium text-foreground">{option.label}</div>
                <div className="truncate text-xs text-muted-foreground">{option.description}</div>
              </div>
            </div>
          </button>
        );
      })}
    </fieldset>
  );
});
