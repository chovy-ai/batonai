import { useService } from '@batonai/bedrock/di/react';
import { useTranslator } from '@batonai/ui';
import { Badge, SettingsRow, SettingsSection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { ISettingsService } from '../settings/contract/settings.interface';
import { settingsMessages } from './settings-i18n';

export const SettingsAboutPanel = observer(function SettingsAboutPanel() {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const githubAuth = settings.model.githubAuth;

  const githubLabel = !githubAuth
    ? t('aboutGithubChecking')
    : githubAuth.installed
      ? t('aboutGithubInstalled', { version: githubAuth.ghVersion || 'gh' })
      : t('aboutGithubNotInstalled');

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection title={t('aboutSection')}>
        <SettingsRow
          title={t('aboutVersionTitle')}
          description={t('aboutVersionDesc')}
          control={<Badge variant="secondary">v0.1.0</Badge>}
        />
        <SettingsRow
          title={t('aboutGithubTitle')}
          description={t('aboutGithubDesc')}
          control={
            <Badge variant={githubAuth?.installed ? 'success' : 'secondary'}>{githubLabel}</Badge>
          }
        />
        <SettingsRow
          title={t('aboutStorageTitle')}
          description={t('aboutStorageDesc')}
          control={<span className="text-xs text-muted-foreground">{t('aboutStorageValue')}</span>}
        />
      </SettingsSection>
    </div>
  );
});
