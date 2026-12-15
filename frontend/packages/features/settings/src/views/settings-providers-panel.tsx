import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Badge, Button, SettingsRow, SettingsSection, Spinner } from '@batonai/ui/components';
import { RefreshCw } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import type { MouseEvent, ReactNode } from 'react';
import { ISettingsService, type Provider, type ProviderRuntime } from '../settings';
import { settingsMessages } from './settings-i18n';
import { SettingsProviderLoginCard } from './settings-provider-login-card';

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

function renderProviderAction(
  item: ProviderRuntime,
  options: {
    cloudSandboxConfigured: boolean;
    providersLoading: boolean;
    providerLoginLoading: boolean;
    loginLabel: string;
    logoutLabel: string;
    onLogin: (e: MouseEvent<HTMLButtonElement>) => void;
    onLogout: (e: MouseEvent<HTMLButtonElement>) => void;
  },
) {
  if (!options.cloudSandboxConfigured) {
    return null;
  }
  if (item.available) {
    return (
      <Button
        size="xs"
        variant="outline"
        data-provider={item.provider}
        disabled={options.providersLoading}
        onClick={options.onLogout}
      >
        {options.logoutLabel}
      </Button>
    );
  }
  return (
    <Button
      size="xs"
      data-provider={item.provider}
      disabled={options.providerLoginLoading}
      onClick={options.onLogin}
    >
      {options.loginLabel}
    </Button>
  );
}

export const SettingsProvidersPanel = observer(function SettingsProvidersPanel() {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const {
    providers,
    providersLoading,
    providersError,
    cloudSandboxConfigured,
    sandbox,
    providerLoginLoading,
  } = settings.model;

  const handleRefresh = usePersistCallback(() => {
    void settings.refreshProviders();
  });
  const handleLoginClick = usePersistCallback((e: MouseEvent<HTMLButtonElement>) => {
    const provider = e.currentTarget.dataset.provider as Provider | undefined;
    if (provider) {
      void settings.startProviderLogin(provider);
    }
  });
  const handleLogoutClick = usePersistCallback((e: MouseEvent<HTMLButtonElement>) => {
    const provider = e.currentTarget.dataset.provider as Provider | undefined;
    if (provider) {
      void settings.logoutProvider(provider);
    }
  });

  const versionLabel = t('providerVersionLabel');
  const commandLabel = t('providerCommandLabel');
  const actionOptions = {
    cloudSandboxConfigured,
    providersLoading,
    providerLoginLoading,
    loginLabel: t('providerLoginAction'),
    logoutLabel: t('providerLogoutAction'),
    onLogin: handleLoginClick,
    onLogout: handleLogoutClick,
  };

  let body: ReactNode;
  if (providersLoading && providers.length === 0) {
    body = (
      <div className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        <span>{t('providersLoading')}</span>
      </div>
    );
  } else if (providersError && providers.length === 0) {
    body = <div className="px-4 py-4 text-sm text-destructive-foreground">{providersError}</div>;
  } else if (providers.length === 0) {
    body = <div className="px-4 py-6 text-sm text-muted-foreground">{t('providersEmpty')}</div>;
  } else {
    body = providers.map((item) => (
      <SettingsRow
        key={item.provider}
        title={item.provider}
        description={formatProviderMeta(item, versionLabel, commandLabel)}
        control={
          <div className="flex items-center gap-2">
            <Badge variant={item.available ? 'success' : 'secondary'}>
              {item.available ? t('providerAvailable') : t('providerUnavailable')}
            </Badge>
            {renderProviderAction(item, actionOptions)}
          </div>
        }
      />
    ));
  }

  const sandboxStatusText = sandbox
    ? `${sandbox.state}${sandbox.status ? ` / ${sandbox.status}` : ''}`
    : 'provisioning';

  return (
    <div className="flex flex-col gap-6">
      {cloudSandboxConfigured ? (
        <SettingsSection title={t('sandboxSection')}>
          <SettingsRow
            title={t('sandboxStatusLabel')}
            description={
              sandbox ? `${sandbox.id} · ${sandbox.vendor}` : '/home/node/batonai/workspaces'
            }
            control={
              <Badge variant={sandbox?.status === 'running' ? 'success' : 'secondary'}>
                {sandboxStatusText}
              </Badge>
            }
          />
          <SettingsRow
            title={t('sandboxWorkspaceLabel')}
            description="/home/node/batonai/workspaces"
            control={<span className="font-mono text-xs text-muted-foreground">root</span>}
          />
        </SettingsSection>
      ) : null}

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

      <SettingsProviderLoginCard />
    </div>
  );
});
