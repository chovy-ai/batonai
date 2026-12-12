import { useTranslator } from '@batonai/ui';
import { SettingsSection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { DaemonStatusBadge } from './daemon-status-badge';
import { DaemonStatusBody } from './daemon-status-body';
import { daemonStatusMessages } from './i18n';

/** Shows the local service connection. The stream reconnects on its own, so there is no manual retry. */
export const DaemonStatusPanel = observer(function DaemonStatusPanel() {
  const t = useTranslator(daemonStatusMessages);
  return (
    <SettingsSection
      title={t('panelTitle')}
      action={
        <span role="status">
          <DaemonStatusBadge />
        </span>
      }
    >
      <DaemonStatusBody />
    </SettingsSection>
  );
});
