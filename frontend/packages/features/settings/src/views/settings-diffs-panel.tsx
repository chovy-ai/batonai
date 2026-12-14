import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
  SettingsRow,
  SettingsSection,
  Switch,
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  DEFAULT_USER_PREFERENCES,
  type DiffColorSchemePreference,
  type DiffLayoutPreference,
  ISettingsService,
} from '../settings/contract/settings.interface';
import { settingsMessages } from './settings-i18n';

export const SettingsDiffsPanel = observer(function SettingsDiffsPanel() {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const prefs = settings.model.preferences;

  const handleLayoutChange = usePersistCallback((value: string | null) => {
    if (value === 'unified' || value === 'split') {
      settings.updatePreferences({ diffLayout: value as DiffLayoutPreference });
    }
  });
  const handleIgnoreWhitespaceChange = usePersistCallback((diffIgnoreWhitespace: boolean) => {
    settings.updatePreferences({ diffIgnoreWhitespace });
  });
  const handleFilesCollapsedChange = usePersistCallback((value: string | null) => {
    if (value === 'expanded' || value === 'collapsed') {
      settings.updatePreferences({ diffFilesCollapsed: value === 'collapsed' });
    }
  });
  const handleHideTestFilesChange = usePersistCallback((diffHideTestFiles: boolean) => {
    settings.updatePreferences({ diffHideTestFiles });
  });
  const handleColorSchemeChange = usePersistCallback((value: string | null) => {
    if (value === 'red-green' || value === 'blue-orange') {
      settings.updatePreferences({ diffColorScheme: value as DiffColorSchemePreference });
    }
  });

  const resetLayout = usePersistCallback(() => settings.resetPreference('diffLayout'));
  const resetWhitespace = usePersistCallback(() =>
    settings.resetPreference('diffIgnoreWhitespace'),
  );
  const resetCollapsed = usePersistCallback(() => settings.resetPreference('diffFilesCollapsed'));
  const resetHideTests = usePersistCallback(() => settings.resetPreference('diffHideTestFiles'));
  const resetColorScheme = usePersistCallback(() => settings.resetPreference('diffColorScheme'));

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title={t('diffsSection')}>
        <SettingsRow
          title={t('diffLayoutTitle')}
          description={t('diffLayoutDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.diffLayout !== DEFAULT_USER_PREFERENCES.diffLayout ? resetLayout : undefined
          }
          control={
            <Select value={prefs.diffLayout} onValueChange={handleLayoutChange}>
              <SelectTrigger className="min-w-44" aria-label={t('diffLayoutTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="unified">{t('diffLayoutUnified')}</SelectItem>
                <SelectItem value="split">{t('diffLayoutSplit')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
        <SettingsRow
          title={t('diffIgnoreWhitespaceTitle')}
          description={t('diffIgnoreWhitespaceDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.diffIgnoreWhitespace !== DEFAULT_USER_PREFERENCES.diffIgnoreWhitespace
              ? resetWhitespace
              : undefined
          }
          control={
            <Switch
              checked={prefs.diffIgnoreWhitespace}
              onCheckedChange={handleIgnoreWhitespaceChange}
              aria-label={t('diffIgnoreWhitespaceTitle')}
            />
          }
        />
        <SettingsRow
          title={t('diffFilesCollapsedTitle')}
          description={t('diffFilesCollapsedDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.diffFilesCollapsed !== DEFAULT_USER_PREFERENCES.diffFilesCollapsed
              ? resetCollapsed
              : undefined
          }
          control={
            <Select
              value={prefs.diffFilesCollapsed ? 'collapsed' : 'expanded'}
              onValueChange={handleFilesCollapsedChange}
            >
              <SelectTrigger className="min-w-44" aria-label={t('diffFilesCollapsedTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="expanded">{t('diffFilesExpanded')}</SelectItem>
                <SelectItem value="collapsed">{t('diffFilesCollapsed')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
        <SettingsRow
          title={t('diffHideTestFilesTitle')}
          description={t('diffHideTestFilesDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.diffHideTestFiles !== DEFAULT_USER_PREFERENCES.diffHideTestFiles
              ? resetHideTests
              : undefined
          }
          control={
            <Switch
              checked={prefs.diffHideTestFiles}
              onCheckedChange={handleHideTestFilesChange}
              aria-label={t('diffHideTestFilesTitle')}
            />
          }
        />
        <SettingsRow
          title={t('diffColorSchemeTitle')}
          description={t('diffColorSchemeDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.diffColorScheme !== DEFAULT_USER_PREFERENCES.diffColorScheme
              ? resetColorScheme
              : undefined
          }
          control={
            <Select value={prefs.diffColorScheme} onValueChange={handleColorSchemeChange}>
              <SelectTrigger className="min-w-48" aria-label={t('diffColorSchemeTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="red-green">{t('diffColorRedGreen')}</SelectItem>
                <SelectItem value="blue-orange">{t('diffColorBlueOrange')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>
    </div>
  );
});
