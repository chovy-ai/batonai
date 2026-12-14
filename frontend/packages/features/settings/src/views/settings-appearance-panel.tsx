import { useService } from '@batonai/bedrock/di/react';
import { type ThemeMode, usePersistCallback, useTheme, useTranslator } from '@batonai/ui';
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
  SettingsRangeControl,
  SettingsRow,
  SettingsSection,
  SettingsThemeCards,
  Switch,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import {
  type ChatWidthPreference,
  DEFAULT_USER_PREFERENCES,
  type HtmlPreviewWidthPreference,
  ISettingsService,
} from '../settings/contract/settings.interface';
import { settingsMessages } from './settings-i18n';
import { SettingsTypographySection } from './settings-typography-section';

export const SettingsAppearancePanel = observer(function SettingsAppearancePanel() {
  const settings = useService(ISettingsService);
  const theme = useTheme();
  const t = useTranslator(settingsMessages);
  const prefs = settings.model.preferences;

  const themeOptions = useMemo(
    () => [
      { mode: 'system' as const, label: t('themeSystemLabel'), description: t('themeSystemDesc') },
      { mode: 'light' as const, label: t('themeLightLabel'), description: t('themeLightDesc') },
      { mode: 'dark' as const, label: t('themeDarkLabel'), description: t('themeDarkDesc') },
    ],
    [t],
  );

  const handleThemeChange = usePersistCallback((mode: ThemeMode) => {
    theme.setMode(mode);
  });
  const handleContrastChange = usePersistCallback((appearanceContrast: number) => {
    settings.updatePreferences({ appearanceContrast });
  });
  const handleGlassOpacityChange = usePersistCallback((glassOpacity: number) => {
    settings.updatePreferences({ glassOpacity });
  });
  const handleChatWidthChange = usePersistCallback((value: string | null) => {
    if (value === 'comfortable' || value === 'wide' || value === 'full') {
      settings.updatePreferences({ chatWidth: value as ChatWidthPreference });
    }
  });
  const handlePreviewWidthChange = usePersistCallback((value: string | null) => {
    if (value === 'chat' || value === 'wide' || value === 'full') {
      settings.updatePreferences({ htmlPreviewWidth: value as HtmlPreviewWidthPreference });
    }
  });
  const handleWordWrapChange = usePersistCallback((wordWrap: boolean) => {
    settings.updatePreferences({ wordWrap });
  });

  const resetContrast = usePersistCallback(() => settings.resetPreference('appearanceContrast'));
  const resetGlassOpacity = usePersistCallback(() => settings.resetPreference('glassOpacity'));
  const resetChatWidth = usePersistCallback(() => settings.resetPreference('chatWidth'));
  const resetPreviewWidth = usePersistCallback(() => settings.resetPreference('htmlPreviewWidth'));
  const resetWordWrap = usePersistCallback(() => settings.resetPreference('wordWrap'));

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title={t('appearanceThemeSection')} variant="plain">
        <SettingsThemeCards
          value={theme.mode}
          options={themeOptions}
          groupLabel={t('appearanceThemeSection')}
          onChange={handleThemeChange}
        />
      </SettingsSection>

      <SettingsSection title={t('appearanceInterfaceSection')}>
        <SettingsRow
          title={t('contrastTitle')}
          description={t('contrastDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.appearanceContrast !== DEFAULT_USER_PREFERENCES.appearanceContrast
              ? resetContrast
              : undefined
          }
          control={
            <SettingsRangeControl
              value={prefs.appearanceContrast}
              min={50}
              max={200}
              step={5}
              unit="%"
              ariaLabel={t('contrastTitle')}
              onValueChange={handleContrastChange}
            />
          }
        />
        <SettingsRow
          title={t('glassOpacityTitle')}
          description={t('glassOpacityDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.glassOpacity !== DEFAULT_USER_PREFERENCES.glassOpacity
              ? resetGlassOpacity
              : undefined
          }
          control={
            <SettingsRangeControl
              value={prefs.glassOpacity}
              min={40}
              max={100}
              step={5}
              unit="%"
              ariaLabel={t('glassOpacityTitle')}
              onValueChange={handleGlassOpacityChange}
            />
          }
        />
        <SettingsRow
          title={t('chatWidthTitle')}
          description={t('chatWidthDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.chatWidth !== DEFAULT_USER_PREFERENCES.chatWidth ? resetChatWidth : undefined
          }
          control={
            <Select value={prefs.chatWidth} onValueChange={handleChatWidthChange}>
              <SelectTrigger className="min-w-44" aria-label={t('chatWidthTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="comfortable">{t('chatWidthComfortable')}</SelectItem>
                <SelectItem value="wide">{t('chatWidthWide')}</SelectItem>
                <SelectItem value="full">{t('chatWidthFull')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
        <SettingsRow
          title={t('htmlPreviewWidthTitle')}
          description={t('htmlPreviewWidthDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.htmlPreviewWidth !== DEFAULT_USER_PREFERENCES.htmlPreviewWidth
              ? resetPreviewWidth
              : undefined
          }
          control={
            <Select value={prefs.htmlPreviewWidth} onValueChange={handlePreviewWidthChange}>
              <SelectTrigger className="min-w-44" aria-label={t('htmlPreviewWidthTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="chat">{t('htmlPreviewWidthChat')}</SelectItem>
                <SelectItem value="wide">{t('htmlPreviewWidthWide')}</SelectItem>
                <SelectItem value="full">{t('htmlPreviewWidthFull')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
        <SettingsRow
          title={t('wordWrapTitle')}
          description={t('wordWrapDescription')}
          resetLabel={t('resetToDefault')}
          onReset={prefs.wordWrap !== DEFAULT_USER_PREFERENCES.wordWrap ? resetWordWrap : undefined}
          control={
            <Switch
              checked={prefs.wordWrap}
              onCheckedChange={handleWordWrapChange}
              aria-label={t('wordWrapTitle')}
            />
          }
        />
      </SettingsSection>

      <SettingsTypographySection />
    </div>
  );
});
