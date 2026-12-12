import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Select, SettingsRow, SettingsSection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { useMemo } from 'react';
import { ISessionBaseService } from '../../session-base/session-base.interface';
import { conversationMessages } from '../i18n';

export const SessionComposerSettings = observer(function SessionComposerSettings() {
  const service = useService(ISessionBaseService);
  const t = useTranslator(conversationMessages);
  const preferences = service.composerPreferences;
  const shortcuts = useMemo(
    () => [
      { value: 'modifier_enter', label: t('composerShortcutModifier') },
      { value: 'enter', label: t('composerShortcutEnter') },
      { value: 'single_line_enter', label: t('composerShortcutSingleLine') },
    ],
    [t],
  );
  const actions = useMemo(
    () => [
      { value: 'steer', label: t('composerSteer') },
      { value: 'queue', label: t('composerQueue') },
    ],
    [t],
  );
  const changeShortcut = usePersistCallback((sendShortcut: string) => {
    if (
      sendShortcut === 'modifier_enter' ||
      sendShortcut === 'enter' ||
      sendShortcut === 'single_line_enter'
    ) {
      service.setComposerPreferences({ ...preferences, sendShortcut });
    }
  });
  const changeAction = usePersistCallback((runningAction: string) => {
    if (runningAction === 'steer' || runningAction === 'queue') {
      service.setComposerPreferences({ ...preferences, runningAction });
    }
  });
  return (
    <SettingsSection title={t('composerSettings')}>
      <SettingsRow label={t('composerShortcutLabel')}>
        <Select
          aria-label={t('composerShortcutLabel')}
          options={shortcuts}
          value={preferences.sendShortcut}
          onValueChange={changeShortcut}
        />
      </SettingsRow>
      <SettingsRow label={t('composerRunningActionLabel')}>
        <Select
          aria-label={t('composerRunningActionLabel')}
          options={actions}
          value={preferences.runningAction}
          onValueChange={changeAction}
        />
      </SettingsRow>
      {service.composerPreferencesError && (
        <p role="alert" className="text-caption text-destructive">
          {service.composerPreferencesError.message}
        </p>
      )}
    </SettingsSection>
  );
});
