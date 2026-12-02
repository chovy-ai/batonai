import { DaemonStatusPanel } from '@batonai/feature-daemon-status/views';
import { SessionComposerSettings } from '@batonai/session-base/views';
import {
  type Locale,
  type ThemeAccent,
  type ThemeMode,
  useI18n,
  usePersistCallback,
  useTheme,
  useTranslator,
} from '@batonai/ui';
import { Button, PageHeader, SettingsRow, SettingsSection } from '@batonai/ui/components';
import { Check, Monitor, Moon, Sun } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent } from 'react';
import { accentSwatchClass } from '../../appearance-switcher';
import { desktopMessages, getThemeAccentLabel, getThemeModeLabel } from '../../desktop-i18n';
import type { PageSlotProps } from '../ui-configuration.interface';

function ThemeModeIcon({ mode }: { readonly mode: ThemeMode }) {
  if (mode === 'light') {
    return <Sun aria-hidden="true" />;
  }
  if (mode === 'dark') {
    return <Moon aria-hidden="true" />;
  }
  return <Monitor aria-hidden="true" />;
}

export const SettingsPage = observer(function SettingsPage({ title, icon: Icon }: PageSlotProps) {
  const t = useTranslator(desktopMessages);
  const { locale, locales, setLocale } = useI18n();
  const { mode, modes, accent, accents, setMode, setAccent } = useTheme();

  const handleModeClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.mode as ThemeMode | undefined;
    if (next) {
      setMode(next);
    }
  });

  const handleAccentClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.accent as ThemeAccent | undefined;
    if (next) {
      setAccent(next);
    }
  });

  const handleLocaleClick = usePersistCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = event.currentTarget.dataset.locale as Locale | undefined;
    if (next) {
      setLocale(next);
    }
  });

  return (
    <>
      <PageHeader title={title} icon={<Icon />} />
      <div className="baton-scrollbar min-h-0 flex-1 overflow-auto px-(--baton-page-padding-x)">
        <div className="mx-auto grid w-full max-w-(--baton-reading-width) gap-6 py-6">
          <SettingsSection title={t('appearanceTitle')}>
            <SettingsRow
              label={t('appearanceModeLabel')}
              description={t('appearanceModeDescription')}
            >
              <div
                className="flex items-center gap-1"
                role="radiogroup"
                aria-label={t('appearanceModeLabel')}
              >
                {modes.map((item) => {
                  const selected = item === mode;
                  return (
                    <Button
                      key={item}
                      variant={selected ? 'outline' : 'ghost'}
                      size="sm"
                      role="radio"
                      aria-checked={selected}
                      data-mode={item}
                      onClick={handleModeClick}
                    >
                      <ThemeModeIcon mode={item} />
                      <span>{getThemeModeLabel(item)}</span>
                    </Button>
                  );
                })}
              </div>
            </SettingsRow>
            <SettingsRow label={t('accentColorLabel')} description={t('accentColorDescription')}>
              <div
                className="flex flex-wrap items-center gap-2"
                role="radiogroup"
                aria-label={t('accentColorLabel')}
              >
                {accents.map((item) => {
                  const selected = item === accent;
                  const label = getThemeAccentLabel(item);
                  return (
                    <Button
                      key={item}
                      variant={selected ? 'outline' : 'ghost'}
                      size="sm"
                      role="radio"
                      aria-checked={selected}
                      data-accent={item}
                      onClick={handleAccentClick}
                    >
                      <span
                        className={`flex size-3.5 items-center justify-center rounded-full ${accentSwatchClass[item]}`}
                      >
                        {selected && (
                          <Check
                            size={12}
                            className="size-3 text-accent-foreground"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span>{label}</span>
                    </Button>
                  );
                })}
              </div>
            </SettingsRow>
          </SettingsSection>

          <SettingsSection title={t('languageTitle')}>
            <SettingsRow label={t('languageLabel')} description={t('languageDescription')}>
              <div
                className="flex items-center gap-1"
                role="radiogroup"
                aria-label={t('languageLabel')}
              >
                {locales.map((item) => {
                  const selected = item.code === locale;
                  return (
                    <Button
                      key={item.code}
                      variant={selected ? 'outline' : 'ghost'}
                      size="sm"
                      role="radio"
                      aria-checked={selected}
                      data-locale={item.code}
                      onClick={handleLocaleClick}
                    >
                      <span>{item.nativeLabel}</span>
                    </Button>
                  );
                })}
              </div>
            </SettingsRow>
          </SettingsSection>

          <SessionComposerSettings />
          <DaemonStatusPanel />
        </div>
      </div>
    </>
  );
});
