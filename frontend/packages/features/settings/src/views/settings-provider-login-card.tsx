import { useService } from '@batonai/bedrock/di/react';
import { usePersistCallback, useTranslator } from '@batonai/ui';
import { Button, Input } from '@batonai/ui/components';
import { ExternalLink } from '@batonai/ui/icons';
import { observer } from 'mobx-react-lite';
import { type ChangeEvent, useState } from 'react';
import { ISettingsService } from '../settings';
import { settingsMessages } from './settings-i18n';

export const SettingsProviderLoginCard = observer(function SettingsProviderLoginCard() {
  const settings = useService(ISettingsService);
  const t = useTranslator(settingsMessages);
  const [authCode, setAuthCode] = useState('');
  const { providerLogin, providerLoginLoading, providerLoginError } = settings.model;

  const handleCodeChange = usePersistCallback((e: ChangeEvent<HTMLInputElement>) => {
    setAuthCode(e.target.value);
  });
  const handleSubmitCode = usePersistCallback(() => {
    const code = authCode.trim();
    if (!code) {
      return;
    }
    setAuthCode('');
    void settings.submitProviderAuthCode(code);
  });
  const handleCancelLogin = usePersistCallback(() => {
    setAuthCode('');
    void settings.cancelProviderLogin();
  });
  const handleOpenVerificationUrl = usePersistCallback(() => {
    const url = settings.model.providerLogin?.verificationUrl;
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  });

  if (!providerLogin && !providerLoginError) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-4 text-sm">
      {providerLoginError ? (
        <div className="text-destructive-foreground">{providerLoginError}</div>
      ) : null}
      {providerLogin ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-foreground">
              {providerLogin.provider} ·{' '}
              {providerLogin.status === 'completed'
                ? t('providerLoginCompleted')
                : t('providerLoginPending')}
            </span>
            <Button size="xs" variant="ghost" onClick={handleCancelLogin}>
              {t('providerLoginCancel')}
            </Button>
          </div>
          {providerLogin.verificationUrl ? (
            <Button
              size="xs-multiline"
              variant="link"
              className="h-auto justify-start px-0 text-left break-all text-primary"
              onClick={handleOpenVerificationUrl}
            >
              <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              <span>{providerLogin.verificationUrl}</span>
            </Button>
          ) : null}
          {providerLogin.oneTimeCode ? (
            <div className="text-xs text-muted-foreground">
              {t('providerLoginCodeLabel')}:{' '}
              <code className="rounded-sm bg-background px-1.5 py-0.5 font-mono text-foreground">
                {providerLogin.oneTimeCode}
              </code>
            </div>
          ) : null}
          {providerLogin.errorMsg ? (
            <div className="text-xs text-destructive-foreground">{providerLogin.errorMsg}</div>
          ) : null}
          {providerLogin.status === 'pending' || providerLogin.status === 'awaiting_code' ? (
            <div className="flex items-center gap-2">
              <Input
                size="sm"
                value={authCode}
                onChange={handleCodeChange}
                placeholder={t('providerLoginCodePlaceholder')}
              />
              <Button
                size="sm"
                disabled={providerLoginLoading || !authCode.trim()}
                onClick={handleSubmitCode}
              >
                {t('providerLoginSubmitCode')}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
});
