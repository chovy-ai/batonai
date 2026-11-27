import {
  type Locale,
  type ThemeAccent,
  type ThemeMode,
  useI18n,
  usePersistCallback,
  useTheme,
  useTranslator,
} from '@batonai/ui';
import { Button, Popover, Tooltip } from '@batonai/ui/components';
import { Check, Monitor, Moon, Sun } from '@batonai/ui/icons';
import { type MouseEvent, memo } from 'react';
import { desktopMessages, getThemeAccentLabel, getThemeModeLabel } from './desktop-i18n';

export const accentSwatchClass: Readonly<Record<ThemeAccent, string>> = {
  ocean: 'bg-swatch-ocean',
  indigo: 'bg-swatch-indigo',
  violet: 'bg-swatch-violet',
  emerald: 'bg-swatch-emerald',
  amber: 'bg-swatch-amber',
  rose: 'bg-swatch-rose',
};

function ModeIcon({ mode }: { readonly mode: ThemeMode }) {
  if (mode === 'light') {
    return <Sun aria-hidden="true" />;
  }
  if (mode === 'dark') {
    return <Moon aria-hidden="true" />;
  }
  return <Monitor aria-hidden="true" />;
}

/** Compact one-click top-bar popover for theme mode, accent color tokens, and display language. */
export const AppearanceQuickSwitcher = memo(function AppearanceQuickSwitcher() {
  const t = useTranslator(desktopMessages);
  const { locale, locales, setLocale } = useI18n();
  const { mode, modes, accent, accents, setMode, setAccent } = useTheme();

  const handleSelectMode = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.mode as ThemeMode | undefined;
    if (next) {
      setMode(next);
    }
  });

  const handleSelectAccent = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.accent as ThemeAccent | undefined;
    if (next) {
      setAccent(next);
    }
  });

  const handleSelectLocale = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.locale as Locale | undefined;
    if (next) {
      setLocale(next);
    }
  });

  const trigger = (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={t('appearanceAndLanguage')}
      data-slot="appearance-quick-switcher"
    >
      <span
        aria-hidden="true"
        className={`size-3.5 rounded-full ring-1 ring-border ${accentSwatchClass[accent]}`}
      />
    </Button>
  );

  return (
    <Popover
      align="end"
      label={t('appearanceAndLanguage')}
      showTriggerTooltip
      triggerTooltip={t('appearanceAndLanguage')}
      trigger={trigger}
    >
      <div className="grid w-60 gap-3">
        <div className="grid gap-1.5">
          <span className="text-caption font-medium text-muted-foreground">
            {t('accentColorLabel')}
          </span>
          <div
            className="grid grid-cols-6 gap-1.5"
            role="radiogroup"
            aria-label={t('accentColorLabel')}
          >
            {accents.map((item) => {
              const selected = item === accent;
              const label = getThemeAccentLabel(item);
              return (
                <Tooltip key={item} side="top" content={label}>
                  <Button
                    variant={selected ? 'outline' : 'ghost'}
                    size="icon-sm"
                    role="radio"
                    aria-checked={selected}
                    aria-label={label}
                    data-accent={item}
                    onClick={handleSelectAccent}
                  >
                    <span
                      className={`flex size-4 items-center justify-center rounded-full ${accentSwatchClass[item]}`}
                    >
                      {selected && (
                        <Check
                          size={12}
                          className="size-3 text-accent-foreground"
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </Button>
                </Tooltip>
              );
            })}
          </div>
        </div>

        <div className="grid gap-1.5">
          <span className="text-caption font-medium text-muted-foreground">
            {t('appearanceModeLabel')}
          </span>
          <div
            className="grid grid-cols-3 gap-1"
            role="radiogroup"
            aria-label={t('appearanceModeLabel')}
          >
            {modes.map((item) => {
              const selected = item === mode;
              return (
                <Button
                  key={item}
                  variant={selected ? 'outline' : 'ghost'}
                  size="xs"
                  role="radio"
                  aria-checked={selected}
                  data-mode={item}
                  onClick={handleSelectMode}
                >
                  <ModeIcon mode={item} />
                  <span>{getThemeModeLabel(item)}</span>
                </Button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-1.5">
          <span className="text-caption font-medium text-muted-foreground">
            {t('languageLabel')}
          </span>
          <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label={t('languageLabel')}>
            {locales.map((item) => {
              const selected = item.code === locale;
              return (
                <Button
                  key={item.code}
                  variant={selected ? 'outline' : 'ghost'}
                  size="xs"
                  role="radio"
                  aria-checked={selected}
                  data-locale={item.code}
                  onClick={handleSelectLocale}
                >
                  <span>{item.nativeLabel}</span>
                </Button>
              );
            })}
          </div>
        </div>
      </div>
    </Popover>
  );
});
