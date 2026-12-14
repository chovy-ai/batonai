import { useService } from '@batonai/bedrock/di/react';
import { type Locale, useI18n, usePersistCallback, useTranslator } from '@batonai/ui';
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
  ISettingsService,
  type SidebarConversationSortOrder,
  type SidebarProjectSortOrder,
  type TimestampFormat,
} from '../settings/contract/settings.interface';
import { settingsMessages } from './settings-i18n';

export const SettingsGeneralPanel = observer(function SettingsGeneralPanel() {
  const settings = useService(ISettingsService);
  const { locale, setLocale } = useI18n();
  const t = useTranslator(settingsMessages);
  const prefs = settings.model.preferences;

  const handleLocaleChange = usePersistCallback((value: string | null) => {
    if (value === 'zh-CN' || value === 'en-US') {
      setLocale(value as Locale);
    }
  });
  const handleTimestampChange = usePersistCallback((value: string | null) => {
    if (value === 'locale' || value === '12-hour' || value === '24-hour') {
      settings.updatePreferences({ timestampFormat: value as TimestampFormat });
    }
  });
  const handleProjectSortChange = usePersistCallback((value: string | null) => {
    if (value === 'updated_at' || value === 'name') {
      settings.updatePreferences({ sidebarProjectSortOrder: value as SidebarProjectSortOrder });
    }
  });
  const handleConversationSortChange = usePersistCallback((value: string | null) => {
    if (value === 'updated_at' || value === 'created_at') {
      settings.updatePreferences({
        sidebarConversationSortOrder: value as SidebarConversationSortOrder,
      });
    }
  });
  const handleArchiveConfirmChange = usePersistCallback((checked: boolean) => {
    settings.updatePreferences({ confirmConversationArchive: checked });
  });
  const handleDeleteConfirmChange = usePersistCallback((checked: boolean) => {
    settings.updatePreferences({ confirmConversationDelete: checked });
  });
  const resetTimestamp = usePersistCallback(() => settings.resetPreference('timestampFormat'));
  const resetProjectSort = usePersistCallback(() =>
    settings.resetPreference('sidebarProjectSortOrder'),
  );
  const resetConversationSort = usePersistCallback(() =>
    settings.resetPreference('sidebarConversationSortOrder'),
  );
  const resetArchiveConfirm = usePersistCallback(() =>
    settings.resetPreference('confirmConversationArchive'),
  );
  const resetDeleteConfirm = usePersistCallback(() =>
    settings.resetPreference('confirmConversationDelete'),
  );

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title={t('generalDisplaySection')}>
        <SettingsRow
          title={t('languageTitle')}
          description={t('languageDescription')}
          control={
            <Select value={locale} onValueChange={handleLocaleChange}>
              <SelectTrigger className="min-w-40" aria-label={t('languageTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="zh-CN">{t('languageZh')}</SelectItem>
                <SelectItem value="en-US">{t('languageEn')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
        <SettingsRow
          title={t('timestampFormatTitle')}
          description={t('timestampFormatDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.timestampFormat !== DEFAULT_USER_PREFERENCES.timestampFormat
              ? resetTimestamp
              : undefined
          }
          control={
            <Select value={prefs.timestampFormat} onValueChange={handleTimestampChange}>
              <SelectTrigger className="min-w-40" aria-label={t('timestampFormatTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="locale">{t('timestampLocale')}</SelectItem>
                <SelectItem value="12-hour">{t('timestamp12Hour')}</SelectItem>
                <SelectItem value="24-hour">{t('timestamp24Hour')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>

      <SettingsSection title={t('generalSidebarSection')}>
        <SettingsRow
          title={t('projectSortTitle')}
          description={t('projectSortDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.sidebarProjectSortOrder !== DEFAULT_USER_PREFERENCES.sidebarProjectSortOrder
              ? resetProjectSort
              : undefined
          }
          control={
            <Select value={prefs.sidebarProjectSortOrder} onValueChange={handleProjectSortChange}>
              <SelectTrigger className="min-w-40" aria-label={t('projectSortTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="updated_at">{t('projectSortUpdated')}</SelectItem>
                <SelectItem value="name">{t('projectSortName')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
        <SettingsRow
          title={t('conversationSortTitle')}
          description={t('conversationSortDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.sidebarConversationSortOrder !==
            DEFAULT_USER_PREFERENCES.sidebarConversationSortOrder
              ? resetConversationSort
              : undefined
          }
          control={
            <Select
              value={prefs.sidebarConversationSortOrder}
              onValueChange={handleConversationSortChange}
            >
              <SelectTrigger className="min-w-40" aria-label={t('conversationSortTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="updated_at">{t('conversationSortUpdated')}</SelectItem>
                <SelectItem value="created_at">{t('conversationSortCreated')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>

      <SettingsSection title={t('generalConfirmSection')}>
        <SettingsRow
          title={t('confirmArchiveTitle')}
          description={t('confirmArchiveDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.confirmConversationArchive !== DEFAULT_USER_PREFERENCES.confirmConversationArchive
              ? resetArchiveConfirm
              : undefined
          }
          control={
            <Switch
              checked={prefs.confirmConversationArchive}
              onCheckedChange={handleArchiveConfirmChange}
              aria-label={t('confirmArchiveTitle')}
            />
          }
        />
        <SettingsRow
          title={t('confirmDeleteTitle')}
          description={t('confirmDeleteDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.confirmConversationDelete !== DEFAULT_USER_PREFERENCES.confirmConversationDelete
              ? resetDeleteConfirm
              : undefined
          }
          control={
            <Switch
              checked={prefs.confirmConversationDelete}
              onCheckedChange={handleDeleteConfirmChange}
              aria-label={t('confirmDeleteTitle')}
            />
          }
        />
      </SettingsSection>
    </div>
  );
});
