import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@batonai/ui/components';
import { observer } from 'mobx-react-lite';
import { DaemonStatusBadge } from './daemon-status-badge';
import { DaemonStatusBody } from './daemon-status-body';

/** Shows the local service connection. The stream reconnects on its own, so there is no manual retry. */
export const DaemonStatusPanel = observer(function DaemonStatusPanel() {
  return (
    <section aria-labelledby="daemon-title">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="daemon-title">本地服务</h2>
          </CardTitle>
          <CardAction role="status">
            <DaemonStatusBadge />
          </CardAction>
        </CardHeader>
        <CardContent>
          <DaemonStatusBody />
        </CardContent>
      </Card>
    </section>
  );
});
