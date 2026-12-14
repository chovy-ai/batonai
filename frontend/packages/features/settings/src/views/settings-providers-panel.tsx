import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, SettingsRow, SettingsSection, Spinner } from '@batonai/ui/components';
import { RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { ISettingsService, type ProviderRuntime } from '../settings/contract/settings.interface';
import { settingsMessages } from './settings-i18n';

function formatProviderMeta(
  item: ProviderRuntime,
  versionLabel: string,
  commandLabel: string,
): string | undefined {
  const parts: string[] = [];
  if (item.version) {
    parts.push(`${versionLabel}: ${item.version}`);
  }
  if (item.command) {
    parts.push(`${commandLabel}: ${item.command}`);
  }
  if (!item.available && item.reason) {
    parts.push(item.reason);
  }
  return parts.length > 0 ? parts.join(' · ') : undefined;
}

export const SettingsProvidersPanel = observer(function SettingsProvidersPanel() {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const { providers, providersLoading, providersError } = settings.model;

  const handleRefresh = usePersistCallback(() => {
    void settings.refreshProviders();
  });

  const versionLabel = t('providerVersionLabel');
  const commandLabel = t('providerCommandLabel');

  const body =
    providersLoading && providers.length === 0 ? (
      <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        <span>{t('providersLoading')}</span>
      </div>
    ) : providersError && providers.length === 0 ? (
      <div className="px-4 py-4 text-sm text-destructive-foreground">{providersError}</div>
    ) : providers.length === 0 ? (
      <div className="px-4 py-6 text-sm text-muted-foreground">{t('providersEmpty')}</div>
    ) : (
      providers.map((item) => (
        <SettingsRow
          key={item.provider}
          title={item.provider}
          description={formatProviderMeta(item, versionLabel, commandLabel)}
          control={
            <Badge variant={item.available ? 'success' : 'secondary'}>
              {item.available ? t('providerAvailable') : t('providerUnavailable')}
            </Badge>
          }
        />
      ))
    );

  return (
    <div className="flex flex-col gap-8">
      <SettingsSection
        title={t('providersSection')}
        action={
          <Button size="xs" variant="outline" disabled={providersLoading} onClick={handleRefresh}>
            <RefreshCw className="size-3.5" aria-hidden />
            <span>{t('providersRefresh')}</span>
          </Button>
        }
      >
        {body}
      </SettingsSection>
    </div>
  );
});
