import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import {
  Input,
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
import type { ChangeEvent } from 'react';
import {
  DEFAULT_USER_PREFERENCES,
  ISettingsService,
} from '../settings/contract/settings.interface';
import { settingsMessages } from './settings-i18n';

const INTERFACE_SIZES = [12, 13, 14, 15, 16, 17, 18, 19, 20] as const;
const CODE_SIZES = [10, 11, 12, 13, 14, 15, 16, 17, 18] as const;

export const SettingsTypographySection = observer(function SettingsTypographySection() {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const prefs = settings.model.preferences;

  const handleSansChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    settings.updatePreferences({ fontFamilySans: event.target.value });
  });
  const handleCodeChange = usePersistCallback((event: ChangeEvent<HTMLInputElement>) => {
    settings.updatePreferences({ fontFamilyCode: event.target.value });
  });
  const handleInterfaceSizeChange = usePersistCallback((value: string | null) => {
    const parsed = Number(value);
    if (Number.isInteger(parsed)) {
      settings.updatePreferences({ fontSizeInterface: parsed });
    }
  });
  const handlePromptSizeChange = usePersistCallback((value: string | null) => {
    const parsed = Number(value);
    if (Number.isInteger(parsed)) {
      settings.updatePreferences({ fontSizePrompt: parsed });
    }
  });
  const handleCodeSizeChange = usePersistCallback((value: string | null) => {
    const parsed = Number(value);
    if (Number.isInteger(parsed)) {
      settings.updatePreferences({ fontSizeCode: parsed });
    }
  });
  const handleSmoothingChange = usePersistCallback((checked: boolean) => {
    settings.updatePreferences({ fontSmoothing: checked });
  });

  const resetSans = usePersistCallback(() => settings.resetPreference('fontFamilySans'));
  const resetCode = usePersistCallback(() => settings.resetPreference('fontFamilyCode'));
  const resetInterfaceSize = usePersistCallback(() =>
    settings.resetPreference('fontSizeInterface'),
  );
  const resetPromptSize = usePersistCallback(() => settings.resetPreference('fontSizePrompt'));
  const resetCodeSize = usePersistCallback(() => settings.resetPreference('fontSizeCode'));
  const resetSmoothing = usePersistCallback(() => settings.resetPreference('fontSmoothing'));

  return (
    <SettingsSection title={t('typographySection')}>
      <SettingsRow
        title={t('fontSansTitle')}
        description={t('fontSansDescription')}
        resetLabel={t('resetToDefault')}
        onReset={
          prefs.fontFamilySans !== DEFAULT_USER_PREFERENCES.fontFamilySans ? resetSans : undefined
        }
        control={
          <Input
            className="w-48"
            value={prefs.fontFamilySans}
            placeholder={t('fontSansPlaceholder')}
            aria-label={t('fontSansTitle')}
            onChange={handleSansChange}
          />
        }
      />
      <SettingsRow
        title={t('fontCodeTitle')}
        description={t('fontCodeDescription')}
        resetLabel={t('resetToDefault')}
        onReset={
          prefs.fontFamilyCode !== DEFAULT_USER_PREFERENCES.fontFamilyCode ? resetCode : undefined
        }
        control={
          <Input
            className="w-48"
            value={prefs.fontFamilyCode}
            placeholder={t('fontCodePlaceholder')}
            aria-label={t('fontCodeTitle')}
            onChange={handleCodeChange}
          />
        }
      />
      <SettingsRow
        title={t('fontSizeInterfaceTitle')}
        description={t('fontSizeInterfaceDescription')}
        resetLabel={t('resetToDefault')}
        onReset={
          prefs.fontSizeInterface !== DEFAULT_USER_PREFERENCES.fontSizeInterface
            ? resetInterfaceSize
            : undefined
        }
        control={
          <Select value={String(prefs.fontSizeInterface)} onValueChange={handleInterfaceSizeChange}>
            <SelectTrigger className="min-w-28" aria-label={t('fontSizeInterfaceTitle')}>
              <SelectValue />
            </SelectTrigger>
            <SelectPopup>
              {INTERFACE_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size} px
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        }
      />
      <SettingsRow
        title={t('fontSizePromptTitle')}
        description={t('fontSizePromptDescription')}
        resetLabel={t('resetToDefault')}
        onReset={
          prefs.fontSizePrompt !== DEFAULT_USER_PREFERENCES.fontSizePrompt
            ? resetPromptSize
            : undefined
        }
        control={
          <Select value={String(prefs.fontSizePrompt)} onValueChange={handlePromptSizeChange}>
            <SelectTrigger className="min-w-28" aria-label={t('fontSizePromptTitle')}>
              <SelectValue />
            </SelectTrigger>
            <SelectPopup>
              {INTERFACE_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size} px
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        }
      />
      <SettingsRow
        title={t('fontSizeCodeTitle')}
        description={t('fontSizeCodeDescription')}
        resetLabel={t('resetToDefault')}
        onReset={
          prefs.fontSizeCode !== DEFAULT_USER_PREFERENCES.fontSizeCode ? resetCodeSize : undefined
        }
        control={
          <Select value={String(prefs.fontSizeCode)} onValueChange={handleCodeSizeChange}>
            <SelectTrigger className="min-w-28" aria-label={t('fontSizeCodeTitle')}>
              <SelectValue />
            </SelectTrigger>
            <SelectPopup>
              {CODE_SIZES.map((size) => (
                <SelectItem key={size} value={String(size)}>
                  {size} px
                </SelectItem>
              ))}
            </SelectPopup>
          </Select>
        }
      />
      <SettingsRow
        title={t('fontSmoothingTitle')}
        description={t('fontSmoothingDescription')}
        resetLabel={t('resetToDefault')}
        onReset={
          prefs.fontSmoothing !== DEFAULT_USER_PREFERENCES.fontSmoothing
            ? resetSmoothing
            : undefined
        }
        control={
          <Switch
            checked={prefs.fontSmoothing}
            onCheckedChange={handleSmoothingChange}
            aria-label={t('fontSmoothingTitle')}
          />
        }
      />
    </SettingsSection>
  );
});
