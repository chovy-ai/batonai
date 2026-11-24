import { SettingsSection } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { DaemonStatusBadge } from './daemon-status-badge';
import { DaemonStatusBody } from './daemon-status-body';

/** Shows the local service connection. The stream reconnects on its own, so there is no manual retry. */
export const DaemonStatusPanel = observer(function DaemonStatusPanel() {
  return (
    <SettingsSection
      title="本地服务"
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
