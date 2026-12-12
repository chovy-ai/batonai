import { useService } from '@batonai/bedrock/di/react';
import { useLocale, useTranslator } from '@batonai/ui';
import { SettingsRow } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { IDaemonStatusService } from '../daemon-status/daemon-status.interface';
import { daemonStatusMessages } from './i18n';

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatStartedAt(date: Date, locale: string): string {
  let formatter = formatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
    formatters.set(locale, formatter);
  }
  return formatter.format(date);
}

export const DaemonStatusDetails = observer(function DaemonStatusDetails() {
  const locale = useLocale();
  const t = useTranslator(daemonStatusMessages);
  const { info } = useService(IDaemonStatusService).model;
  if (!info) {
    return null;
  }
  return (
    <>
      <SettingsRow label={t('version')}>
        <span className="font-mono text-label break-words text-muted-foreground tabular-nums">
          {info.version}
        </span>
      </SettingsRow>
      <SettingsRow label={t('pid')}>
        <span className="font-mono text-label text-muted-foreground tabular-nums">{info.pid}</span>
      </SettingsRow>
      <SettingsRow label={t('startedAt')}>
        <time
          className="text-label text-muted-foreground tabular-nums"
          dateTime={info.startedAt.toISOString()}
        >
          {formatStartedAt(info.startedAt, locale)}
        </time>
      </SettingsRow>
    </>
  );
});
