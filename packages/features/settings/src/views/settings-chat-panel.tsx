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
} from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import {
  type ComposerPreferences,
  DEFAULT_COMPOSER_PREFERENCES,
  DEFAULT_USER_PREFERENCES,
  ISettingsService,
  type SideThreadOpenTarget,
  type ToolCallVisibilityPreference,
} from '../settings/contract/settings.interface';
import { settingsMessages } from './settings-i18n';

export const SettingsChatPanel = observer(function SettingsChatPanel() {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const prefs = settings.model.preferences;
  const composer = settings.model.composerPreferences;

  const handleSendShortcutChange = usePersistCallback((value: string | null) => {
    if (value === 'modifier_enter' || value === 'enter' || value === 'single_line_enter') {
      settings.updateComposerPreferences({
        sendShortcut: value as ComposerPreferences['sendShortcut'],
      });
    }
  });
  const handleRunningActionChange = usePersistCallback((value: string | null) => {
    if (value === 'steer' || value === 'queue') {
      settings.updateComposerPreferences({
        runningAction: value as ComposerPreferences['runningAction'],
      });
    }
  });
  const handleSideThreadTargetChange = usePersistCallback((value: string | null) => {
    if (value === 'panel' || value === 'main') {
      settings.updatePreferences({ sideThreadOpenTarget: value as SideThreadOpenTarget });
    }
  });
  const handleToolVisibilityChange = usePersistCallback((value: string | null) => {
    if (
      value === 'show_all' ||
      value === 'hide_successful' ||
      value === 'hide_all' ||
      value === 'zen'
    ) {
      settings.updatePreferences({
        toolCallVisibility: value as ToolCallVisibilityPreference,
      });
    }
  });

  const resetSendShortcut = usePersistCallback(() =>
    settings.resetComposerPreference('sendShortcut'),
  );
  const resetRunningAction = usePersistCallback(() =>
    settings.resetComposerPreference('runningAction'),
  );
  const resetSideThreadTarget = usePersistCallback(() =>
    settings.resetPreference('sideThreadOpenTarget'),
  );
  const resetToolVisibility = usePersistCallback(() =>
    settings.resetPreference('toolCallVisibility'),
  );

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title={t('chatComposerSection')}>
        <SettingsRow
          title={t('sendShortcutTitle')}
          description={t('sendShortcutDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            composer.sendShortcut !== DEFAULT_COMPOSER_PREFERENCES.sendShortcut
              ? resetSendShortcut
              : undefined
          }
          control={
            <Select value={composer.sendShortcut} onValueChange={handleSendShortcutChange}>
              <SelectTrigger className="min-w-56" aria-label={t('sendShortcutTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="modifier_enter">{t('sendShortcutModEnter')}</SelectItem>
                <SelectItem value="single_line_enter">{t('sendShortcutSingleLine')}</SelectItem>
                <SelectItem value="enter">{t('sendShortcutEnter')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>

      <SettingsSection title={t('followUpSection')}>
        <SettingsRow
          title={t('runningActionTitle')}
          description={t('runningActionDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            composer.runningAction !== DEFAULT_COMPOSER_PREFERENCES.runningAction
              ? resetRunningAction
              : undefined
          }
          control={
            <Select value={composer.runningAction} onValueChange={handleRunningActionChange}>
              <SelectTrigger className="min-w-44" aria-label={t('runningActionTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="steer">{t('runningActionSteer')}</SelectItem>
                <SelectItem value="queue">{t('runningActionQueue')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>

      <SettingsSection title={t('chatSubthreadsSection')}>
        <SettingsRow
          title={t('sideThreadTargetTitle')}
          description={t('sideThreadTargetDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.sideThreadOpenTarget !== DEFAULT_USER_PREFERENCES.sideThreadOpenTarget
              ? resetSideThreadTarget
              : undefined
          }
          control={
            <Select value={prefs.sideThreadOpenTarget} onValueChange={handleSideThreadTargetChange}>
              <SelectTrigger className="min-w-44" aria-label={t('sideThreadTargetTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="panel">{t('sideThreadTargetPanel')}</SelectItem>
                <SelectItem value="main">{t('sideThreadTargetMain')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>

      <SettingsSection title={t('chatActivitySection')}>
        <SettingsRow
          title={t('toolCallVisibilityTitle')}
          description={t('toolCallVisibilityDescription')}
          resetLabel={t('resetToDefault')}
          onReset={
            prefs.toolCallVisibility !== DEFAULT_USER_PREFERENCES.toolCallVisibility
              ? resetToolVisibility
              : undefined
          }
          control={
            <Select value={prefs.toolCallVisibility} onValueChange={handleToolVisibilityChange}>
              <SelectTrigger className="min-w-56" aria-label={t('toolCallVisibilityTitle')}>
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="show_all">{t('toolVisibilityShowAll')}</SelectItem>
                <SelectItem value="hide_successful">{t('toolVisibilityHideSuccessful')}</SelectItem>
                <SelectItem value="hide_all">{t('toolVisibilityHideAll')}</SelectItem>
                <SelectItem value="zen">{t('toolVisibilityZen')}</SelectItem>
              </SelectPopup>
            </Select>
          }
        />
      </SettingsSection>
    </div>
  );
});
